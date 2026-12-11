//@ts-check

import fs from "fs/promises"
import { tryReadJSON } from "./util/io";
import { FormattableError } from "../common/error";

//a data cache stored locally using the best kind of database : a giant JSON file that is written/read in full every time

/** 
 * @typedef {import("../common/types").Set} Set
 * @typedef {import("fs").PathLike} PathLike
 */

/** 
 * @param {Set[]} sets @param {number?} lastDate  
 * @typedef {{sets: Set[], lastDate: number?}} PlayerData @returns {PlayerData} 
 */
function newPlayerObject(sets = [], lastDate = null){
    return {sets, lastDate}
}

export class SGGDataCache {
    /** @type {{players: {[id: string]: PlayerData}}} */
    #data = {players: {}};
    #path;
    
    /** @param {PathLike?} path  */
    constructor(path = "out/_cache.json"){
        if (!path) throw new FormattableError(null, "Cannot initialize data cache with path", path);
        this.#path = path;
    }

    async load(){
        const res = await tryReadJSON(this.#path);
        if (res) this.#data = res;
    }

    save(){
        return fs.writeFile(this.#path, JSON.stringify(this.#data), {encoding: "utf-8"});
    }

    /** @param {number} playerID @param {Set[]} sets @param {number} lastDate */
    addSets(playerID, sets, lastDate){
        let playerObject = this.#data.players[playerID];
        if (playerObject){ 
            playerObject.sets = playerObject.sets.concat(sets);
            playerObject.sets.sort((a, b) => a.completedAt - b.completedAt);
            if (!playerObject.lastDate || lastDate > playerObject.lastDate) playerObject.lastDate = lastDate;
            return playerObject.sets;
        } else {
            this.#data.players[playerID] = newPlayerObject(sets, lastDate);
            return [];
        }
    }

    /** @param {number} playerID @returns {PlayerData | undefined} */
    getSets(playerID){
        return this.#data.players[playerID];
    }
}

/** @param {PathLike=} path  */
export async function loadCache(path){
    const cache = new SGGDataCache(path);
    await cache.load();
    return cache;
}