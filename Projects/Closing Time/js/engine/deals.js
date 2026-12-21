// deals.js — buyer-side flow: viewings, offers, NPC listing-agent negotiation, contingencies, closing.
import { DB, fmtMoney } from "../data.js";
import { S, uid, log, sfx, addRep, addXP, addCash, rand, randInt, randRange, scheduleItem, unschedule, contentClient, isWeekend, getClientRec } from "../state.js";
import { trueValue, appraisalFor, marketHeat, bumpKnowledge, knowledgeEdge } from "./market.js";
import { checkReveals, fitScore, satisfactionDelta, patienceTick, rollReferral } from "./clients.js";
import { financingType, DEFAULT_FINANCING } from "./financing.js";
import { clauseOf, escalateAgainst, DEFAULT_INCREMENT } from "./escalation.js";
import { isCommercial, COMMERCIAL_TOPICS, underwrite, sideRate, DEBT, dscrText } from "./commercial.js";

// ---------- VIEWINGS ----------
export function startViewing(rec, listing) {
  if (!rec.viewed[listing.id]) rec.viewed[listing.id] = { revealedIssues: [], askedTopics: [] };
  const v = rec.viewed[listing.id];
  const reveals = [];
  listing.hiddenIssues.forEach((is, i) => {
    if (is.discovery === "visible" && !v.revealedIssues.includes(i)) { v.revealedIssues.push(i); reveals.push(i); }
  });
  markKnown(rec, listing.id, reveals);
  bumpKnowledge(listing.neighborhood);
  // Feature-triggered hidden pref reveals
  const prefHits = [];
  for (const f of listing.features) prefHits.push(...checkReveals(rec, { trigger: "feature", value: f }));
  reveals.forEach(i => prefHits.push(...checkReveals(rec, { trigger: "issueSeverity", value: listing.hiddenIssues[i].severity })));
  return { visibleIssues: reveals, prefHits, weekendBonus: isWeekend(S.day) };
}

export function askTopics(listing) {
  // Topics the player can ask the listing agent about during a viewing. The
  // red herrings matter: a topic appearing on the list must not itself be the
  // tell. A building gets a different list of them, because nobody asks a
  // light-industrial bay about the neighbours and nobody asks a three-bedroom
  // for its rent roll — and a list that leaked which kind of question this
  // listing was would answer the question before it was asked.
  const topics = new Set(listing.hiddenIssues.filter(is => is.discovery.startsWith("question")).map(is => is.topic));
  (isCommercial(listing) ? COMMERCIAL_TOPICS : ["roof", "water", "hvac", "permits", "neighbors"]).forEach(t => topics.add(t));
  return [...topics];
}

export function askQuestion(rec, listing, topic) {
  const v = rec.viewed[listing.id];
  v.askedTopics.push(topic);
  const found = [];
  listing.hiddenIssues.forEach((is, i) => {
    if (is.discovery === "question" && is.topic === topic && !v.revealedIssues.includes(i)) {
      v.revealedIssues.push(i); found.push(i);
    }
  });
  markKnown(rec, listing.id, found);
  const prefHits = checkReveals(rec, { trigger: "topic", value: topic });
  found.forEach(i => prefHits.push(...checkReveals(rec, { trigger: "issueSeverity", value: listing.hiddenIssues[i].severity })));
  return { found, prefHits };
}

export function orderPreInspection(rec, listing) {
  addCash(-450, "pre-offer inspection at " + listing.address);
  const v = rec.viewed[listing.id] || (rec.viewed[listing.id] = { revealedIssues: [], askedTopics: [] });
  const found = [];
  listing.hiddenIssues.forEach((is, i) => {
    if (!v.revealedIssues.includes(i)) { v.revealedIssues.push(i); found.push(i); }
  });
  markKnown(rec, listing.id, found);
  return found;
}

function markKnown(rec, listingId, idxs) {
  if (!rec.knownIssues[listingId]) rec.knownIssues[listingId] = [];
  idxs.forEach(i => { if (!rec.knownIssues[listingId].includes(i)) rec.knownIssues[listingId].push(i); });
}

export function discloseToClient(rec, listing) {
  // Player tells the client everything they currently know. Honesty pays (usually).
  const known = rec.knownIssues[listing.id] || [];
  if (!rec.toldIssues[listing.id]) rec.toldIssues[listing.id] = [];
  const fresh = known.filter(i => !rec.toldIssues[listing.id].includes(i));
  fresh.forEach(i => rec.toldIssues[listing.id].push(i));
  if (fresh.length) {
    const c = contentClient(rec);
    const honestyW = revealedHonestyWeight(rec);
    satisfactionDelta(rec, Math.round(3 * fresh.length * honestyW), "your straight talk about the house's problems");
    S.stats.honesty += fresh.length;
    // Dealbreaker topics may kill interest — better now than later.
    fresh.forEach(i => checkReveals(rec, { trigger: "topic", value: listing.hiddenIssues[i].topic || "" }));
  }
  return fresh;
}

function revealedHonestyWeight(rec) {
  const c = contentClient(rec);
  let w = 1;
  c.hiddenPrefs.forEach((p, i) => { if (rec.revealed.includes(i) && p.data && p.data.honestyWeight) w = p.data.honestyWeight; });
  return w;
}

// ---------- OFFERS & NEGOTIATION ----------
export function writeOffer(rec, listing, price, opts) {
  // opts: {waiveInspection, waiveAppraisal, closeDays}
  //
  // The financing type is copied onto the deal rather than read back off the
  // client record every time. An offer's terms are fixed the day it is written;
  // nothing should be able to change what is already on the table underneath it,
  // and it puts the buyer side in the same shape as the seller side, where
  // spawnNPCOffer() has always stamped `financing` onto the offer itself.
  const financing = rec.financing || DEFAULT_FINANCING;
  const f = financingType(financing);
  const deal = {
    id: uid("deal"), mode: "buyer", clientRecId: rec.recId, listingId: listing.id,
    price, ask: S.listingsState[listing.id].price,
    waiveInspection: !!opts.waiveInspection,
    // Cash has no lender and therefore no appraisal contingency to waive. Recording
    // it as waived rather than absent would be the same milestone either way, but
    // it would also hand agentRespond() a free 0.015 on top of cash's own 0.03.
    waiveAppraisal: f.needsAppraisal ? !!opts.waiveAppraisal : false,
    financing,
    closeDays: Math.max(f.minCloseDays, opts.closeDays || 28),
    // The buyer's own escalation clause, or null. Same shape and same
    // arithmetic as the NPC clauses on the seller side — one implementation, so
    // a player who learns what a clause does to them learns what it does for
    // them. What it costs is in agentRespond(): a clause tells the listing
    // agent your ceiling, and a listing agent who knows your ceiling counters at
    // it. See escalation.js.
    escalation: normalizeClause(opts.escalation, price),
    stage: "offerPending", round: 0, agentId: listing.listingAgentId,
    milestones: [], createdDay: S.day,
  };
  S.deals.push(deal);
  rec.dealId = deal.id;
  log(`Offer written: ${fmtMoney(price)} on ${listing.address} (ask ${fmtMoney(deal.ask)}), ${f.label}, closing in ${deal.closeDays} days. Sent to ${DB.agents[deal.agentId].name}.`, "deal", undefined, rec.recId);
  return deal;
}

/** The financing record behind a deal. Never undefined, whatever a save holds. */
export const dealFinancing = deal => financingType(deal && deal.financing);

/** A clause off a form, cleaned, or null. A cap under the offer is not a clause. */
function normalizeClause(e, price) {
  if (!e) return null;
  const cap = Number(e.cap), increment = Number(e.increment) || DEFAULT_INCREMENT;
  if (!Number.isFinite(cap) || cap <= price) return null;
  return { cap: Math.round(cap), increment: Math.max(1, Math.round(increment)) };
}

/**
 * What a competing offer does to a deal that carries a clause.
 *
 * The `competingOffer` event used to ask the player to pick a raise out of the
 * air. A clause is the answer to that question, written in advance: the price
 * moves by itself, one increment over the other number, and stops at the cap.
 * Returns null for a deal with no clause, which is every deal written before
 * this existed.
 */
export function fireBuyerClause(deal, competingPrice) {
  const before = deal.price;
  const r = escalateAgainst(deal, competingPrice);
  if (!r.clause) return null;
  deal.price = r.final;
  const rec = getClientRec(deal.clientRecId);
  log(r.final > before
    ? `Your escalation clause fires on ${DB.listings[deal.listingId].address}: ${fmtMoney(before)} becomes ${fmtMoney(r.final)}${r.capped ? ` — the cap, and it may not be enough` : ""}. Nobody had to make a decision at 9pm.`
    : `Your clause on ${DB.listings[deal.listingId].address} does not move: ${fmtMoney(competingPrice)} is already past your ${fmtMoney(r.clause.cap)} cap.`,
    r.final > before ? "deal" : "bad", undefined, rec && rec.recId);
  return { from: before, to: r.final, capped: r.capped, cap: r.clause.cap };
}

export function agentRespond(deal, priceOffered) {
  // NPC listing agent decides: accept / counter / reject.
  const agent = DB.agents[deal.agentId];
  const listing = DB.listings[deal.listingId];
  const ls = S.listingsState[deal.listingId];
  deal.round++;
  const heat = marketHeat(listing.neighborhood);
  const domFlex = Math.min(0.08, ls.dom / 1000);            // stale listings bend
  // How much softer this agent gets for terms rather than price. Financing sits
  // on the same scale as the two waivers: cash is worth both of them at once
  // because it is both of them at once, FHA costs you more than a waiver buys.
  // The <=21-day bonus is now partly a financing consequence too — FHA's floor
  // of 30 days puts it out of reach, VA's 35 more so.
  // A clause on the paper is worth a waiver's worth of strength — it says this
  // buyer will not be outbid by small money — and it costs the buyer the same
  // information it buys them. See the counter below.
  const clause = clauseOf(deal);
  const strengthBonus = (deal.waiveInspection ? 0.015 : 0) + (deal.waiveAppraisal ? 0.015 : 0)
    + (deal.closeDays <= 21 ? 0.01 : 0) + dealFinancing(deal).strength
    + (clause ? 0.015 : 0);
  const floor = deal.ask * (1 - agent.tolerance - domFlex + (heat - 1) * 0.05 - strengthBonus);
  const r = priceOffered / deal.ask;
  if (priceOffered >= floor) {
    return { verdict: "accept", say: pickHook(agent, "accept") };
  }
  if (deal.round >= 3 || priceOffered < deal.ask * 0.82) {
    return { verdict: "reject", say: pickHook(agent, "reject") };
  }
  // Counter between offer and ask, weighted by counterAggression.
  //
  // Unless you told them your ceiling. An escalation clause is a written
  // promise to go to the cap, and a listing agent reading one has no reason to
  // ask for a dollar less than the cap — which is the price of the 0.015 above,
  // and the reason a clause is a decision rather than a free upgrade. It only
  // bites when the cap is above what they would have asked for anyway.
  const base = Math.round((priceOffered + (deal.ask - priceOffered) * (0.45 + agent.counterAggression * 0.45)) / 500) * 500;
  const counter = clause ? Math.max(base, Math.min(clause.cap, deal.ask)) : base;
  return { verdict: "counter", counter, say: pickHook(agent, "counter"), readTheClause: !!clause && counter > base };
}

export function pickHook(agent, key) {
  const arr = agent.dialogueHooks[key] || [""];
  return arr[Math.floor(Math.random() * arr.length)];
}

export function acceptDeal(deal) {
  sfx("deal");
  const rec = getClientRec(deal.clientRecId);
  const listing = DB.listings[deal.listingId];
  deal.stage = "underContract";
  S.listingsState[deal.listingId].status = "underContract";
  const base = S.day;
  const wk = d => { while (isWeekend(d)) d++; return d; }; // bank-side milestones land on weekdays
  const f = dealFinancing(deal);
  if (!deal.waiveInspection) deal.milestones.push({ day: base + 3, type: "inspection", done: false });
  // No lender, no lender's contingencies. A cash deal under contract has an
  // inspection (if the buyer wanted one) and a closing date, and that is all —
  // which is the whole reason a listing agent takes less money for it.
  if (f.needsAppraisal && !deal.waiveAppraisal) deal.milestones.push({ day: wk(base + 7), type: "appraisal", done: false });
  if (f.needsFinancing) deal.milestones.push({ day: wk(base + 12), type: "financing", done: false });
  deal.milestones.push({ day: base + deal.closeDays, type: "closing", done: false });
  deal.milestones.forEach(m => scheduleItem(m.day, `${cap(m.type)} — ${listing.address}`, m.type, deal.id));
  satisfactionDelta(rec, 8, "going under contract");
  log(`Under contract at ${fmtMoney(deal.price)} — ${listing.address}, ${f.label}. Closing in ${deal.closeDays} days.`, "milestone", undefined, rec.recId);
}

export function killDeal(deal, why, repHit = 0) {
  deal.stage = "dead";
  const rec = getClientRec(deal.clientRecId);
  if (rec) { rec.dealId = null; satisfactionDelta(rec, -12, "the deal collapsing"); }
  if (deal.listingId && S.listingsState[deal.listingId]) S.listingsState[deal.listingId].status = "onMarket";
  unschedule(it => it.ref === deal.id);
  if (repHit) addRep(-repHit, why, rec && rec.recId);
  log(`Deal dead: ${why}`, "bad", undefined, rec && rec.recId);
}

// ---------- MILESTONE RESOLUTION (called by calendar on the day) ----------
export function resolveMilestone(deal, m) {
  const rec = getClientRec(deal.clientRecId);
  const listing = DB.listings[deal.listingId];
  m.done = true;
  if (m.type === "inspection") return resolveInspection(deal, rec, listing);
  if (m.type === "appraisal") return resolveAppraisal(deal, rec, listing);
  if (m.type === "financing") return resolveFinancing(deal, rec);
  if (m.type === "closing") return resolveClosing(deal, rec, listing);
}

function resolveInspection(deal, rec, listing) {
  const v = rec.viewed[listing.id] || { revealedIssues: [] };
  const newFinds = [];
  listing.hiddenIssues.forEach((is, i) => { if (!v.revealedIssues.includes(i)) { v.revealedIssues.push(i); newFinds.push(i); } });
  markKnown(rec, listing.id, newFinds);
  // Anything the player knew (disclosureRequired) and never told the client now detonates.
  const told = rec.toldIssues[listing.id] || [];
  const hidden = (rec.knownIssues[listing.id] || []).filter(i =>
    listing.hiddenIssues[i].disclosureRequired && !told.includes(i) && !newFinds.includes(i));
  if (hidden.length) {
    satisfactionDelta(rec, -20, "finding out you sat on known problems");
    addRep(-10, "a client learned you withheld a required disclosure", rec.recId);
  }
  if (!newFinds.length) {
    log(`Inspection at ${listing.address}: clean enough. The inspector seems almost disappointed.`, "", undefined, rec.recId);
    return { ok: true };
  }
  const worst = newFinds.map(i => listing.hiddenIssues[i]).sort((a, b) => sevRank(b) - sevRank(a))[0];
  const totalCost = newFinds.reduce((s, i) => s + listing.hiddenIssues[i].repairCost, 0);
  // Queue a player choice.
  S.choiceQueue.push({
    kind: "inspectionResult", dealId: deal.id, newFinds, totalCost,
    text: `Inspection at ${listing.address} turns up: ${newFinds.map(i => listing.hiddenIssues[i].desc).join("; ")}. Estimated cost: ${fmtMoney(totalCost)}.`,
    severity: worst.severity,
  });
  return { ok: false, pending: true };
}

export function inspectionDecision(deal, decision, totalCost) {
  const rec = getClientRec(deal.clientRecId);
  const listing = DB.listings[deal.listingId];
  const agent = DB.agents[deal.agentId];
  if (decision === "walk") {
    killDeal(deal, `${contentClient(rec).name} walked over inspection findings at ${listing.address}.`);
    satisfactionDelta(rec, 10, "you backing their decision to walk");
    return;
  }
  if (decision === "credit") {
    const askCredit = Math.round(totalCost * 0.8);
    const odds = 0.35 + (1 - agent.counterAggression) * 0.4 + knowledgeEdge(listing.neighborhood) * 0.15;
    if (rand() < odds) {
      deal.price -= askCredit;
      log(`${agent.name} grumbles but concedes a ${fmtMoney(askCredit)} repair credit. "${pickHook(agent, "accept")}"`, "deal", undefined, rec.recId);
      satisfactionDelta(rec, 10, "you fighting for a repair credit");
    } else {
      log(`${agent.name} refuses any credit. "${pickHook(agent, "reject")}"`, "bad", undefined, rec.recId);
      const c = contentClient(rec);
      if (rand() < 0.35) { killDeal(deal, `${c.name} wouldn't proceed without a credit.`); return; }
      satisfactionDelta(rec, -6, "eating the repair costs");
    }
    return;
  }
  satisfactionDelta(rec, -3, "proceeding as-is past the inspection");
}

function resolveAppraisal(deal, rec, listing) {
  const f = dealFinancing(deal);
  // An FHA or VA appraiser is doing two jobs: an opinion of value and a review
  // against minimum property standards. Anything dealbreaker-severity in the
  // house is written down against the loan whether or not the buyer knew about
  // it, which is why a cash buyer and an FHA buyer can get two different answers
  // out of the same appraiser on the same house. Conventional gets the value
  // opinion only, exactly as before.
  const conditionHit = f.lenderCondition
    ? listing.hiddenIssues.filter(is => is.severity === "dealbreaker").reduce((s, is) => s + is.repairCost, 0)
    : 0;
  const appr = appraisalFor(deal.price, trueValue(listing)) - conditionHit;
  if (appr >= deal.price) { log(`Appraisal on ${listing.address}: at value. The lender exhales.`, "", undefined, rec.recId); return { ok: true }; }
  const gap = Math.round(deal.price - appr);
  S.choiceQueue.push({
    kind: "appraisalGap", dealId: deal.id, gap,
    text: `Appraisal on ${listing.address} comes in ${fmtMoney(gap)} under contract price.`
      + (conditionHit ? ` The ${f.label} appraiser wrote down ${fmtMoney(conditionHit)} of required repairs on the way past.` : ""),
  });
  return { ok: false, pending: true };
}

export function appraisalDecision(deal, decision, gap) {
  const rec = getClientRec(deal.clientRecId);
  const listing = DB.listings[deal.listingId];
  const agent = DB.agents[deal.agentId];
  if (decision === "cover") {
    if (deal.price <= rec.budget) { // client can find the cash if still within stretch
      log(`${contentClient(rec).name} covers the ${fmtMoney(gap)} gap in cash. Nobody enjoys this.`, "deal", undefined, rec.recId);
      satisfactionDelta(rec, -5, "covering an appraisal gap");
    } else { killDeal(deal, "the appraisal gap was more cash than the buyer could raise."); }
    return;
  }
  if (decision === "renegotiate") {
    const odds = 0.3 + (1 - agent.tolerance * 10) * 0 + (S.listingsState[listing.id].dom > 40 ? 0.25 : 0.05) + (1 - agent.counterAggression) * 0.3;
    if (rand() < odds) {
      deal.price -= gap;
      log(`${agent.name} drops the price to appraisal. "${pickHook(agent, "accept")}"`, "deal", undefined, rec.recId);
      satisfactionDelta(rec, 12, "you saving the deal at the appraised price");
    } else {
      killDeal(deal, `${agent.name} wouldn't budge to appraisal. "${pickHook(agent, "reject")}"`);
    }
    return;
  }
  killDeal(deal, "the appraisal gap killed it.");
}

function resolveFinancing(deal, rec) {
  const f = dealFinancing(deal);
  const listing = DB.listings[deal.listingId];
  // A commercial loan is not a roll. See resolveCommercialFinancing().
  if (f.id === "commercial" && isCommercial(listing)) return resolveCommercialFinancing(deal, rec, listing);
  const rate = S.market.rate;
  // Was a flat 0.04 for every buyer alive. The seller side has charged FHA 0.12
  // against everyone else's 0.05 since it was written; these are the same
  // numbers seen from the buyer's chair, plus a per-type sensitivity to the
  // headline rate — a VA rate moves less than the market does, an FHA borrower
  // feels every basis point of it.
  let failChance = f.failBase + Math.max(0, rate - 6.5) * 0.03 * f.rateSensitivity;
  if (deal.price > rec.budget) failChance += 0.15;
  if (rand() < failChance) {
    killDeal(deal, `${contentClient(rec).name}'s financing fell through at the eleventh hour.`);
    return { ok: false };
  }
  log(`Financing clear for ${contentClient(rec).name}. The underwriter found no further feelings to have.`, "", undefined, rec.recId);
  return { ok: true };
}

/**
 * The commercial financing milestone: arithmetic, not a die.
 *
 * Every other way a deal dies in this game is a roll — a fall-through chance,
 * noise around an appraised value, an authored issue surfacing. This one is a
 * subtraction the player could have done on the day they wrote the offer, off
 * numbers that were on the flyer: NOI over debt service, against 1.20. If it
 * clears, the loan funds and nothing else happens; if it does not, the bank
 * sizes the loan to 1.20 and the gap is the exact dollar amount nobody has.
 *
 * Which means the only player who meets this milestone is the one who did not
 * look, and the shortfall tells them precisely what they missed. That is the
 * lesson of the tier, and it is why this branch has no rand() in it at all.
 */
function resolveCommercialFinancing(deal, rec, listing) {
  const u = underwrite(rec, listing, deal.price);
  if (u.sizes) {
    log(`The bank sizes the loan on ${listing.address}: ${dscrText(u.dscr)} coverage against a ${DEBT.minDscr.toFixed(2)}x test. Funded.`, "", undefined, rec.recId);
    return { ok: true };
  }
  S.choiceQueue.push({
    kind: "loanShortfall", dealId: deal.id, shortfall: u.shortfall, sizingPrice: u.sizingPrice,
    text: `The bank underwrites ${listing.address} at ${dscrText(u.dscr)} against a ${DEBT.minDscr.toFixed(2)}x test and cuts the loan. `
      + `At ${fmtMoney(deal.price)} the building's ${fmtMoney(u.noi)} of net income will not carry ${fmtMoney(u.debtService)} of debt service. `
      + `Short ${fmtMoney(u.shortfall)}. The number that finances today is ${fmtMoney(u.sizingPrice)}.`,
  });
  return { ok: false, pending: true };
}

/**
 * Three ways out of a loan that will not size, and only one of them is free.
 * Deliberately the same shape as appraisalDecision() — cover it, push the
 * seller to the number, or let it die — because they are the same situation
 * from two different lenders' chairs, and a player who has met one should
 * recognise the other.
 */
export function loanShortfallDecision(deal, decision, shortfall, sizingPrice) {
  const rec = getClientRec(deal.clientRecId);
  const listing = DB.listings[deal.listingId];
  const agent = DB.agents[deal.agentId];
  if (decision === "cover") {
    // Their budget is the most building they can buy. A loan cut below what
    // that assumed is equity they have not got, unless the price left room.
    if (deal.price + shortfall <= rec.budget) {
      log(`${contentClient(rec).name} wires the extra ${fmtMoney(shortfall)} in equity. Their return goes down by exactly that much and they say so.`, "deal", undefined, rec.recId);
      satisfactionDelta(rec, -6, "putting unplanned equity into the deal");
    } else {
      killDeal(deal, `the loan came up ${fmtMoney(shortfall)} short and ${contentClient(rec).name} had no more equity to put in.`);
    }
    return;
  }
  if (decision === "renegotiate") {
    // A seller asked to come down to the number the bank will lend on has one
    // question, which is how far down. The size of the cut is most of the
    // answer: a 2% trim on a stale building is routine and a 20% haircut is a
    // different conversation, so the ask itself moves the odds.
    const cut = Math.max(0, (deal.price - sizingPrice) / deal.price);
    const odds = 0.3 + (S.listingsState[listing.id].dom > 40 ? 0.25 : 0.05)
      + (1 - agent.counterAggression) * 0.3 + knowledgeEdge(listing.neighborhood) * 0.1
      - cut * 1.5;
    if (rand() < odds) {
      deal.price = sizingPrice;
      log(`${agent.name} takes ${fmtMoney(sizingPrice)} — the number the bank will lend on. "${pickHook(agent, "accept")}"`, "deal", undefined, rec.recId);
      satisfactionDelta(rec, 12, "you repricing the deal to what the building finances");
    } else {
      killDeal(deal, `${agent.name} would not come down to what the bank would lend. "${pickHook(agent, "reject")}"`);
    }
    return;
  }
  killDeal(deal, "the loan would not size and nobody would move.");
}

function resolveClosing(deal, rec, listing) {
  deal.stage = "closed";
  S.listingsState[deal.listingId].status = "sold";
  // 3% a side on a house, 2% on a building. The rate is lower and the cheque
  // is larger, which is the trade the whole tier is: one commercial closing is
  // worth three starters and takes most of a season to find.
  const gross = deal.price * sideRate(listing);
  const split = DB.brokerages[S.brokerageId].commissionSplit;
  const net = gross * split;
  addCash(net, `commission — ${listing.address} closed at ${fmtMoney(deal.price)}`, rec.recId);
  S.stats.closed++; S.stats.volume += deal.price;
  const xp = { starter: 40, mid: 70, luxury: 120, commercial: 200 }[listing.tier] || 40;
  addXP(xp, "closed a " + listing.tier + " purchase", rec.recId);
  // Final satisfaction: fit + budget respect
  const fit = fitScore(rec, listing);
  satisfactionDelta(rec, Math.round((fit - 55) / 3), "how well the house actually fits");
  if (deal.price <= rec.budget * 0.97) satisfactionDelta(rec, 5, "coming in under budget");
  rec.status = "closedBuyer"; rec.dealId = null;
  const c = contentClient(rec);
  addRep(Math.max(1, Math.round((rec.satisfaction - 50) / 8)), `${c.name} closed on a home (satisfaction ${rec.satisfaction})`, rec.recId);
  log(`CLOSED: ${c.name} — ${listing.address}, ${fmtMoney(deal.price)}. Keys, tears, a fruit basket.`, "milestone", undefined, rec.recId);
  rollReferral(rec);
  return { ok: true, closed: true };
}

export const sevRank = is => ({ cosmetic: 1, moderate: 2, dealbreaker: 3 })[is.severity] || 0;
const cap = s => s[0].toUpperCase() + s.slice(1);
