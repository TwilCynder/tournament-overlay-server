//TODO : implement operation IDs
/*
A terme, il faudrait que le client garde tous les messages envoyés et les trie par opération, de manière à pouvoir afficher :
- juste le dernier message sur la dernière opération
- le dernier message sur chaque opération (de manière à pouvoir voir le statut actuel, mais aussi un historique des opérations avec leur résultat)
- un historique complet des messages

ne pas oublier : à terme on pourra déclencher un build depuis l'UI, donc ça fera une très grosse masse de msgs pour une seule opération

Rewrite typescript : fonctions créant les objets message ; le type sera dérivé des valeurs de retour de ces fonctions
*/

import { WebSocketServer } from "ws";
import { FormattableError, printError } from "../common/error.js";
import { getServerErrorMessage } from "./serverError.js";

/** 
 * importin types
 * @typedef {import("./wsProtocol").OperationFeedbackStatus} OperationFeedbackStatus
 * @typedef {import("./wsProtocol").OperationFeedbackMode} OperationFeedbackMode
 * @typedef {import("./wsProtocol").OperationFeedbackMessage} OperationFeedbackMessage
 * @typedef {import("./wsProtocol").OperationFeedback} OperationFeedback
 */

/** @param {WebSocket} ws @param {*} obj  */
function sendJSON(ws, obj){
    ws.send(JSON.stringify(obj))
}

/** @param {WebSocket} ws @param {OperationFeedbackMode} mode @param {OperationFeedback | OperationFeedback[]} feedback */
function sendOperationFeedbackMessage(ws, feedback){
    sendJSON(ws, {type: "operation-feedback", feedback});
}

/** @param {WebSocket} ws @param {...[OperationFeedbackMode, OperationFeedbackStatus?, string?]} feedbacks */
function sendOperationFeedback(ws, ...feedbacks){
    sendOperationFeedbackMessage(ws, feedbacks.map(([mode, status, message]) => ({mode, status, message})));
}

/** @param {WebSocket} ws @param {OperationFeedbackStatus} feedbackStatus @param {string?} message  */
function sendOperationStateFeedback(ws, feedbackStatus = null, message = null){
    sendOperationFeedbackMessage(ws, {mode: "state", status: feedbackStatus, message});
}

/** @param {WebSocket} ws @param {OperationFeedbackStatus} feedbackStatus @param {string?} message  */
function sendOperationInfoFeedback(ws, feedbackStatus = null, message = null){
    sendOperationFeedbackMessage(ws, {mode: "info", status: feedbackStatus, message});
}

/**
 * @param {WebSocket} ws 
 * @param {import("./wsProtocol").Status} status 
 */
function sendStatusMessage(ws, status){
    sendJSON(ws, Object.assign({type: "status"}, status));
}

/**
 * Sends an error message through websocket based on the Error that happened : uses the user-friendly message if it's a ServerError
 * @param {WebSocket} ws @param {Error} err 
 */
function handleWSServerError(ws, err){
    const message = getServerErrorMessage(err);

    sendOperationStateFeedback(ws, "error", message);

    printError("Error while processing WS request :", err);
}

/** @param {WebSocket} ws @param {Promise<unknown>} promise  */
function handleAsyncTask(ws, promise){
    return promise.catch(handleWSServerError.bind(null, ws));
}

/** @param {WebSocket} ws @param {() => Promise<unknown>} f  */
function runAsyncTask(ws, f){
    sendOperationStateFeedback(ws);
    return handleAsyncTask(ws, f());
}

/** @param {string?} slug @param {ReturnType<import("./dataManager.js").DataManager['tryGetData']>} data   @returns {import("./wsProtocol").Status}*/
function getDataStatus(slug, data){
    if (!slug) return {mode: "nothing-loaded"};

    return data ?
        {mode: "data-loaded", slug, eventInfo: {numEntrants: data.players.length, name: data.event.tournament.name + " - " + data.event.name}} : 
        {mode: "event-set", slug} 
}

/** @param {import("./dataManager.js").DataManager} dm  */
function getDMStatus(dm){
    return {
        data: getDataStatus(dm.getEvent(), dm.tryGetData()),
        operationState: dm.getOperationState()
    };
}

/**
 * @param {import("./dataManager.js").DataManager} dataManager 
 * @param {WebSocketServer} wss 
 */
export function initWS(wss, dataManager){
    wss.on("connection", (ws, _req) => {
        ws.on("message", (rawMsg, isBinary) => {
            try {
                if (isBinary) throw new FormattableError(null, "Invalid message received : binary message");

                /** @type {import("./wsProtocol").WSControlMessageIncoming} */
                let msg = JSON.parse(rawMsg.toString());

                switch (msg.op){
                    case "load-data":
                        runAsyncTask(ws, async() => {
                            const result = await dataManager.load(msg.url);
                            if (!result) throw "Data was already loaded";

                            sendOperationStateFeedback(ws, "success", "Loaded event from TSH - data file " + (
                                result.loaded ? "loaded" : 
                                result.reason ? "couldn't be loaded : " + result.reason.message :
                                "not found"
                            ));
                        });          
                        break;
                    case "retry-load-data":
                        runAsyncTask(ws, async () => {
                            const result = await dataManager.loadCurrentEvent();
                            if (!result) throw "Data was already loaded";
                            sendOperationStateFeedback(ws, "success", 
                                result.loaded ? "Data loaded" : "Still no data"
                            );
                        });
                        break;
                    case "build-data":
                        runAsyncTask(ws, async () => {
                            const result = await dataManager.reinitSGGAPI(msg.sggog_addr);
                            if (result) sendOperationInfoFeedback(ws, null, result.message);

                            const {data, savePromise} = await dataManager.buildAndSave(msg.fast_mode);

                            if (!savePromise){
                                sendOperationStateFeedback(ws, "success");
                                return;
                            }

                            sendOperationFeedback(ws, 
                                ["info", "success", "Built data"],
                                ["state", null, "Saving to file ..."]
                            );

                            await dataManager.saveData();

                            sendOperationStateFeedback(ws, "success", "Saved to file");
                                                 
                        });
                        break;
                    case "reset": 
                        dataManager.unloadEvent();
                        sendOperationStateFeedback(ws, "success");
                        break;
                }
            } catch (err) {
                handleWSServerError(ws, err)
            }
        });

        sendStatusMessage(ws, getDMStatus(dataManager));
    })

    dataManager.addListener("change", ({data, operationState}) => {
        const status = {
            data: data ? getDataStatus(data.slug, data.data) : undefined,
            operationState
        }

        for (const ws of wss.clients){
            sendStatusMessage(ws, status);
        }
    })
}