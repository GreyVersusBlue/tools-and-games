// Where things are in each picture: [left, top, width, height] in percent.
// "keeper" is the person to talk to; "goose" is Dividend. A picture with no
// entry here still plays: its objects show as a list. Check placement with
// SHOTS=<folder> node test/browser.mjs after adding one.
export const HOTSPOTS = {
"02_arrival": { goose:[57,35,18,56], coach:[31.5,29,22,41], town:[54,8,30,26] },
"03_your_room": { coat:[5,21,29,62], ledger:[70.5,55,11,9], telegraph:[80.5,52,9.5,11], shelf:[40.5,25,11,24], tree:[90,40,10,33], window:[72,5,15.5,34], quilt:[39,51,28,36] },
"04_square_bright": { tree:[42.5,6,16,60], fountain:[30.5,51,15.5,30], bandstand:[20,27,17.5,34], board:[65,58,10,30], stall:[5.5,48,17,31], lamp:[66,36,6.5,21] },
"04_square_uneasy": { tree:[42.5,6,16,62], fountain:[30.5,51,15.5,30], bandstand:[20,27,17.5,36], board:[65,58,10,24], stall:[7,48,16,29], lamp:[66,36,6.5,21] },
"04_square_crisis": { tree:[41,8,17.5,58], fountain:[30.5,53,15.5,28], bandstand:[20,28,17.5,36], board:[65,58,10,24], stall:[6,48,16,29], lamp:[66,37,6.5,20] },
"loc_01_pub_before": { keeper:[22.5,20,14,34], taps:[36.5,36,10.5,16], dartboard:[42,17,8,21], slate:[54,9.5,11,35], snug:[70,15,13,64], gloves:[52,64,13.5,19], goose:[83.5,55,12.5,31] },
"loc_01_pub_after": { keeper:[24,20,13,34], taps:[36.5,36,10.5,16], dartboard:[42,17,8,21], slate:[54,4,11,43], snug:[70,15,13,22], gloves:[52,64,13.5,19], goose:[78,64,10,22] },
"loc_02_exchange_before": { keeper:[38.5,39,9.5,53], bell:[6.5,48,16,41], ticker:[48,58,10,34], pudding:[66,45,15,46], ladder:[81.5,28,8,56], hats:[27,48,8,43], goose:[51.5,19.5,5,12] },
"loc_02_exchange_after": { keeper:[40,40,8,51], bell:[9,47,13,41], ticker:[48,58,10,33], pudding:[67,46,14,44], ladder:[82,28,8,54], hats:[18,76,22,20], goose:[51.5,19,5.5,14] },
"loc_03_candleworks_before": { keeper:[43,24,13.5,66], vat:[20.5,45,17,35], window:[2.5,8,16,84], petition:[56.5,57,25,37], candle:[82,23,7,62], snuffers:[89,59,11,36], goose:[70.5,48,5.5,15] },
"loc_03_candleworks_after": { keeper:[42.5,24,13.5,66], vat:[22,50,14,31], window:[2.5,7,14.5,86], petition:[56.5,54,24.5,36], candle:[81.5,22,6.5,63], snuffers:[88.5,58,11,37], goose:[70,48,6,13] },
"loc_04_mistletoe_before": { keeper:[22.5,20,16,70], rack:[4.5,14,13,70], pigeonholes:[45.5,0,18,43], scales:[41,31,9.5,26], sofa:[68,41,32,42], phone:[53,39,5.5,17], goose:[74.5,68,16,18] },
"loc_04_mistletoe_after": { keeper:[23.5,20,15,75], rack:[4.5,14,13,70], pigeonholes:[47.5,0,16,38], scales:[40,31,10.5,27], sofa:[63.5,28,36,46], phone:[51,40,11,15], goose:[75.5,73,12,13] },
"loc_05_sleighs_before": { keeper:[42,28,16,58], red:[12,51,28,38], tarp:[60,49,29,38], paint:[6.5,73,8,19], runners:[80.5,66,17,26], shed:[57,14,27,37], goose:[28,35,7.5,20] },
"loc_05_sleighs_after": { keeper:[42,28,16,58], red:[13,57,27,31], tarp:[60,50,28,35], paint:[6,73,8,19], runners:[80.5,66,17,26], shed:[57,15,27,37], goose:[28,35,8,20] },
"loc_06_bank_before": { keeper:[35,21,12,67], vault:[7,21,27.5,60], teller:[85.5,20,14.5,60], scales:[50.5,36,12.5,24], first:[60,46,9.5,43], fern:[73,41,12.5,40], goose:[69.5,57,5.5,21] },
"loc_06_bank_after": { keeper:[11,31,11,53], vault:[7,20,30,60], teller:[84,20,16,60], scales:[28,36,34,52], first:[62,47,8,41], fern:[74,41,12.5,41], goose:[69.5,57,5.5,21] },
"loc_07_toyworks_before": { keeper:[15.5,26,17,65], belt:[31,60,57,35], clock:[28.5,6,9,41], nutcracker:[58.5,7,11,56], suggestions:[76,35,8,15], paint:[82,49,17,36], goose:[46,40,11,28] },
"loc_07_toyworks_after": { keeper:[18,26,14,53], belt:[30,55,57,42], clock:[28.5,6,9,41], nutcracker:[59.5,6,9.5,54], suggestions:[76.5,35,7,15], paint:[82,50,18,22], goose:[46,40,11,28] },
"loc_08_planning_before": { keeper:[30.5,27,13,61], charts:[43.5,11,27,38], model:[47,50,29,45], tubes:[84.5,0,15.5,92], trays:[72,34,10.5,28], mitten:[2,49,29,42], goose:[72,17,10,18] },
"loc_10_returns_before": { keeper:[34,31,16,37], chute:[12.3,0,19.5,70], wall:[81.5,0,18.5,95], scarf:[26.5,67,46.5,28], stamps:[71,57,9,19], shelf:[65,18,15.5,18], goose:[51.5,33,12.5,42] },
"loc_10_returns_after": { keeper:[35.5,42,10,21], chute:[12,0,20,68], wall:[81.5,0,18.5,97], scarf:[46,42,8.5,20], stamps:[71,57,8.5,19], shelf:[65,18,15,18], goose:[51.5,33,13,42] },
"loc_11_common_before": { keeper:[28,36,12.5,54], pond:[0,66,22,22], post:[20,24,6,60], trough:[57,65,16,19], wall:[38,47,30,13], hut:[67,32,27,40], goose:[70,13,10,21] },
"loc_12_baths_before": { keeper:[32,34,9.5,56], gold:[20,27.5,16.5,56], plain:[42,27.5,16,56], plank:[63.5,27.5,16.5,56], pipe:[13,8,60,19], towels:[84.5,36,12.5,58], goose:[72,59,11.5,33] },
"loc_11_common_after": { keeper:[28,37,12,52], pond:[0,63,20,22], post:[20.5,25,5,58], trough:[57,66,15,12], wall:[40,47,28,12], hut:[67,32,27,38], goose:[69.5,14,9.5,20] },
"loc_12_baths_after": { keeper:[56.5,35,10.5,55], gold:[20,28,16,56], plain:[42,28,16,56], plank:[63.5,28,16.5,56], pipe:[13,9,60,18], towels:[84.5,35,12.5,59], goose:[72.5,60,11,33] },
// Track scenes. An object the picture doesn't show is left out here and stays in the list.
"track_1_exchange_midpoint": { tape:[25,0,45,18], nib:[50,22,17,55], crowd:[70,51,30,33] },
"track_1_exchange_climax": { half:[35,35,10,27], inside:[55,35,10,27], crowd:[0,46,22,40] },
"track_2_guild_midpoint": { brazier:[44,42,8,35], soldiers:[58,43,8,33], machine:[50,30,9,13] },
"track_2_guild_climax": { biscuit:[44,62,11,13], minutes:[32,66,9,11], patterns:[31,80,9,9] },
"track_3_bank_midpoint": { band:[49,43,19,32], queue:[3,50,38,34] },
"track_3_bank_climax": { painting:[62,36,13,19], kettle:[53,42,6,26], wax:[59,52,8,16] },
"track_4_council_midpoint": { soldier:[41,13,34,72], nail:[60,34,8,12], child:[20,52,8,32] },
"track_4_council_climax": { clerk:[6,30,13,57], minutes:[19,51,12,14] },
"track_5_wick_midpoint": { buffet:[38,50,12,26], statue:[52,34,5.5,23] },
"track_5_wick_climax": { ray:[46,46,23,24], bulb:[19,50,9,14], letter:[0,54,11,24] },
"track_6_commune_midpoint": { jacket:[51,64,18,20], sleeper:[16,35,22,40], babysit:[7,48,8,14] },
"track_6_commune_climax": { spoons:[43,37,20,18], quilt:[55,60,8,12] },
};
// The town map: every landmark, plus the square.
export const MAP = { pub:[17,9,11,24], exchange:[27.5,13,17,33], candleworks:[39.5,2,11,24], mistletoe:[52.5,9,8.5,27], bank:[58.5,24,14.5,25], enough:[66,7,23,22], sleighs:[73,31,24,28], returns:[3.5,30,24.5,31], planning:[26,46,19,41], toyworks:[55,47.5,19.5,38], baths:[79.5,60,18.5,32], common:[4,70,21,27], square:[45,30,9.5,30] };
