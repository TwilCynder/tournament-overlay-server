import { deep_get, deep_get_raw } from "startgg-helper-node/util";
import { FormattableError } from "../common/error.js";
import { QueryManager } from "./util/queryManager.js";
import util from "util"

/**
 * @import * as SGGH from "startgg-helper-node"
 * @import {Set, StartGGSet} from "../common/types"
 */

const logs = {
    query: ({id}) => "Querying sets for player " + id + " ..."
}

class SetValidityError {
    constructor(msg, obj){this.msg = msg, this.obj = obj}
}

class SkipSetSentinel {
    constructor(){}
}

function deep_get_or_else(obj, ...path){
    let res = deep_get_raw(obj, false, ...path);
    if (res === false) throw new SetValidityError("Nothing at path" + path.join("."), obj);
    return res;
}

/** @param {StartGGSet} startggSet @returns {Set} */
function processSet(startggSet){
    try {
        if (!startggSet.slots || startggSet.slots.length != 2) throw new SkipSetSentinel;

        let winner = null;
        const slots = startggSet.slots.map((slot, i) => {
            const entrant = deep_get_or_else(slot, "entrant");
            if (entrant.isDisqualified) throw new SkipSetSentinel;
            const participants = deep_get_or_else(entrant, "participants");

            const ids = participants.map((participant) => participant.player.id);
            const score = deep_get_raw(slot, null, "standing", "stats", "score", "value");
            if (score < 0) throw new SkipSetSentinel;
            const placement = deep_get_or_else(slot, "standing", "placement");
            if (placement == 1) winner = i;
            return {ids, score, placement};
        })

        if (winner === null) throw new SetValidityError("No winner found");

        return {
            id: deep_get_or_else(startggSet, "id"),
            event: deep_get_or_else(startggSet, "event"),
            fullRoundText: deep_get_or_else(startggSet, "fullRoundText"),
            completedAt: deep_get_or_else(startggSet, "completedAt"),
            slots,
            winner
        }
    } catch (err){
        if (err instanceof SetValidityError){
            console.error("Invalid set (dropping it) : ", err.msg, "in obj", JSON.stringify(err.obj), " | Set object :", util.inspect(startggSet, false, null, true));
        } else if (!(err instanceof SkipSetSentinel)){
            throw err;
        }
        return null;
    }
}

/** 
 * @param {SGGH.Query} query @param {any} client @param {number} id @param {SGGH.TimedQuerySemaphore} limiter @param {number?} after 
 */
function getPlayerSetsFromSGG(query, client, id, limiter, after){
    return query.executePaginated(client, {id, after}, "player.sets", limiter, {/*maxElements: 100*/}, true)
        .catch(err => {
            throw new FormattableError(err, "Could not fetch sets for player", id);
        })
        .then((/**@type {any[]} */ res) => {
            if (!res) return null;
            let sets = res.map(processSet).filter(set => !!set);
            if (after) sets = sets.filter(set => set.completedAt >= after);
            return sets;
        })
}

export async function getPlayersSetsFactory(queryManager = new QueryManager){
    const query = await queryManager.try("playerSets", new URL("./graphql/PlayerSets.gql", import.meta.url), {retries: 6, logs});

    /** 
     * @param {any} client @param {number} id @param {import("startgg-helper").TimedQuerySemaphore} limiter @param {import("./dataCache.js").SGGDataCache=} cache
     */
    return async function getPlayerSets(client, id, limiter, cache){
        if (cache){
            const cachedData = cache.getSets(id);
            let newSets = await getPlayerSetsFromSGG(query, client, id, limiter, cachedData?.lastDate);
            if (!newSets) return cachedData?.sets;
            return cache.addSets(id, newSets);
        } else {
            return await getPlayerSetsFromSGG(query, client, id, limiter);
        }
    }
}