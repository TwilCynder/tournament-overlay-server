import { green, yellow } from "../common/consoleUtil.js";
import { getPlayersSetsFactory } from "./getPlayerSets.js";
import { QueryManager } from "./util/queryManager.js";

export async function getPlayersDataFactory(queryManager = new QueryManager){
    const getPlayerSets = await getPlayersSetsFactory(queryManager);

    /** 
     * @param {import("graphql-request").GraphQLClient} client 
     * @param {import("../common/dataTypes.js").PlayerObject[]} players 
     * @param {import("startgg-helper-node").TimedQuerySemaphore} limiter 
     * @param {{slow_mode: boolean, onPlayerProgress: import("./types.js").PlayerProgressCallback}} config
     */
    return async function getPlayersData(client, players, limiter, config){
        if (config.slow_mode){
            let result = [];
            let count = 0;
            for (const player of players){
                result.push({player, sets: await getPlayerSets(client, player.id, limiter)});
                count ++;
                console.log(`----- Finished fetching sets for player ${player.gamerTag} (${yellow(player.id)}) - (${green(count)}/${green(players.length)}) ----`);
                if (config.onPlayerProgress) config.onPlayerProgress(count, players.length);
            }
            return result;
        } else {
            let count = 0;
            return await Promise.all(players.map(async player => {
                const sets = await getPlayerSets(client, player.id, limiter);
                count++;

                if (sets){
                    console.log(`----- Finished fetching sets for player ${player.gamerTag} (${player.id}) -----`)
                } else {
                    console.warn(`----- Couldn't fetch sets for player ${player.gamerTag} (${player.id}) -----`)
                }
                if (config.onPlayerProgress) config.onPlayerProgress(count, players.length);
                
                return {player, sets}
            })).then(arr => arr.filter(player => player.sets));
        }
    }
}