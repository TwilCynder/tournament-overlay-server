import { DelayQueryLimiter, TimedQuerySemaphore } from "startgg-helper-node";
import { QueryManager } from "./util/queryManager.js";
import { getEventInfoFactory } from "./getEventEntrants.js";
import { getPlayersDataFactory } from "./playerData.js";
import { buildMatchesMatrix } from "./head2headMatrix.js";
import { durationString } from "./util/timeString.js";
import { loadCache } from "./dataCache.js";

/** @template {(...args: any[]) => any} F @param {F?} f @param {Parameters<F>} args */
function callBack(f, ...args){
    if (f) f(...args);
}

//TODO : récupérer les noms de videogame, penser à les mettre dans le cache

/**
 * @param {any} client 
 * @param {string} eventSlug Event slug
 * @param {TimedQuerySemaphore} limiter 
 * @param {Object} config 
 * @param {boolean} config.slow_mode Send only one request at a time 
 * @param {import("./types.js").PlayerProgressCallback} config.onPlayerProgress
 * @param {(total: number) => void} config.onEventData
 * @param {(err: Error) => void} config.onError called when a non-fatal error occurs (i.e. the build process continues, but the caller might want to be informed)
 */
export async function build(client, eventSlug, limiter, config){

    const qm = new QueryManager;
    const [getEventInfo, getPlayersData] = await Promise.all([
        getEventInfoFactory(qm),
        getPlayersDataFactory(qm)]
    );

    console.log("Loading entrants for event", eventSlug);

    let startTime = Date.now();

    const eventData = await getEventInfo(client, eventSlug, limiter);
    console.log("Event :", eventData.event.tournament.name, "-", eventData.event.name, "-", eventData.event.videogame.name, "- (" + eventData.event.videogame.id + ")")
    for (const entrant of eventData.players){
        console.log("-", entrant.gamerTag);
    }

    callBack(config.onEventData, eventData.players.length);

    const cache = await loadCache().catch(err => callBack(config.onError, err));

    const players = eventData.players;
    const playersData = await getPlayersData(client, players, limiter, cache, config);

    if (cache) await cache.save().catch(err => callBack(config.onError, err));
    limiter.stop();

    console.log("Loaded players sets in", durationString(Date.now() - startTime));

    startTime = Date.now();    

    console.log("Building head-to-head matrix");
    const matrix = buildMatchesMatrix(playersData, {game: eventData.event.videogame.id});

    console.log("Build matrix in", durationString(Date.now() - startTime));

    delete eventData.players;

    const timestamp = Date.now();

    return {
        matrix, players,
        eventSlug,
        event: eventData.event,
        timestamp
    }
}