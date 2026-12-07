import { DelayQueryLimiter, TimedQuerySemaphore } from "startgg-helper-node";
import { QueryManager } from "./util/queryManager.js";
import { getEventInfoFactory } from "./getEventEntrants.js";
import { getPlayersDataFactory } from "./playerData.js";
import { buildMatchesMatrix } from "./head2headMatrix.js";
import { durationString } from "./util/timeString.js";

/**
 * TODO : callbacks
 * @param {string} eventSlug Event slug
 * @param {TimedQuerySemaphore} limiter 
 * @param {Object} config 
 * @param {boolean} config.slow_mode Send only one request at a time 
 * @param {import("./types.js").PlayerProgressCallback} config.onPlayerProgress
 * @param {(total: number) => void} config.onEventData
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

    if (config.onEventData) config.onEventData(eventData.players.length);

    const players = eventData.players.slice(0, 4);
    const playersData = await getPlayersData(client, players, limiter, config);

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