import { ContentSwitcher, showElement } from "./src/DOMUtil.js";
import { sendJSON } from "./src/WSUtil.js";
import { InvalidMessageError, OperationManager } from "./src/operationManager.js";

/**
 * @typedef {import("../src/server/wsProtocol.js").WSControlMessageIncoming} WSCommand
 * @typedef {import("../src/server/wsProtocol.js").WSControlMessageOutcoming} WSMessage
 * @typedef {import("../src/server/wsProtocol.js").OperationFeedbackMessage} WSFeedbackMessage
 * @typedef {import("../src/server/wsProtocol.js").OperationFeedback} OperationFeedback
 * @typedef {import("../src/server/wsProtocol.js").Status} WSStatusMessage  
 */
 
const url = "ws://" + window.location.host;
const ws = new WebSocket(url);

const PANELS = {
    nothingLoaded: document.getElementById("nothing-loaded"),
    eventSelected: document.getElementById("event-selected"),
    dataLoaded: document.getElementById("data-loaded"),
    serverBusy: document.getElementById("info-server-busy"),
    connectionLost: document.getElementById("info-connection-lost"),
}
const statusElement = document.getElementById("status");
const feedbackElement = document.getElementById("feedback");

const contentSwitcher = new ContentSwitcher(document.querySelector(".panel.initial")); 

const operations = {
    loadEventFromTSH: {name: "Load event from TSH", body: () => ({op: "load-data", url: null})},
    unloadEvent: {name: "Unselect event", body: () => ({op: "reset"})},
    retryLoading: {name: "Retry loading event data", body: () => ({op: "retry-load-data"})},
    buildData: {name: "Build data", body: (fast_mode, sggog_addr) => ({op: "build-data", sggog_addr, fast_mode})}
}

let currentOperation = new OperationManager;

/** @template T @param {T | T[]} obj @param {(elt: T) => void} f  */
function applyToSingleOrArray(obj, f){
    if (obj instanceof Array) obj.forEach(obj => f(obj));
    else f(obj);
}

/** @param {WSFeedbackMessage} feedbackMessage  */
function processFeedbackResponse(feedbackMessage){
    try {
        applyToSingleOrArray(feedbackMessage.feedback, (feedback) => {

            switch (feedback.mode){
                case "state": 
                    currentOperation.setState(feedback.message, feedback.status);
                    break;
                case "info": 
                    currentOperation.addLog(feedback.message, feedback.status);
                    break;
            }
        });

        feedbackElement.innerHTML = currentOperation.getStatusHTML();
    } catch (err){
        console.error("Error while processing feedback message :", err);

        feedbackElement.innerHTML = '<span class="error-message">' + (
            err instanceof InvalidMessageError ? "Internal Error (invalid communication from server)" :
            "Internal Error"
        ) + '</span>'
    }
}

/** @param {WSStatusMessage} message */
function processStatusMessage(message){
    switch (message.mode){
        case "nothing-loaded": 
            contentSwitcher.showElement(PANELS.nothingLoaded);
            statusElement.innerHTML = "No event selected";
            break;
        case "event-set":
            contentSwitcher.showElement(PANELS.eventSelected);
            statusElement.innerHTML = `Event selected : <span class="greenish">${message.slug}</span> <br> <span class="pink">No data loaded</span>`;
            break;
        case "data-loaded":
            contentSwitcher.showElement(PANELS.dataLoaded);
            const eventInfo = message.eventInfo;
            statusElement.innerHTML = `Data loaded : <span class="greenish">${eventInfo.name}</span> with <span class="number">${eventInfo.numEntrants}</span> entrants`
            break;
    }
}

ws.addEventListener("message", (event) => {
    /** @type {WSMessage} */
    const obj = JSON.parse(event.data);
    console.log(obj)
    switch (obj.type){
        case "operation-feedback":
            processFeedbackResponse(obj);
            break;
        case "status":
            processStatusMessage(obj);
            break;
    }
});

ws.addEventListener("close", () => {
    feedbackElement.innerHTML = '<span class="error-message">Lost connection with server - check that it is still running and reload the page</span>';
    contentSwitcher.showElement(PANELS.connectionLost);
})


/** @param {WSCommand} obj @param {Operation} op @param {...any} args  */
function sendCommand(ws, op, ...args){
    sendJSON(ws, op.body(...args));
    currentOperation.startOperation(op);
    feedbackElement.innerHTML = currentOperation.getStatusHTML();
}

const forAll = (selector, callback) => document.querySelectorAll(selector).forEach(element => callback(element));

forAll(".button-load-event", (elt) => elt.onclick = () => {
    sendCommand(ws, operations.loadEventFromTSH);
});
forAll(".button-unload-event", (elt) => elt.onclick = () => {
    sendCommand(ws, operations.unloadEvent);
});
forAll(".button-retry-data", (elt) => elt.onclick = () => {
    sendCommand(ws, operations.retryLoading);
});
forAll(".button-build-data .form-button-title", (elt) => {
    const parentButton = elt.closest(".button");
    const fastModeForm = parentButton.querySelector(".form-api-fast-mode");
    const sggogAddrForm = parentButton.querySelector(".form-sggog-addr");
    elt.onclick = () => sendCommand(ws, operations.buildData, fastModeForm.checked, sggogAddrForm.value);
});
forAll(".form-button", (elt) => {
    elt.querySelector(".form-button-arrow").onclick = () => elt.classList.toggle("expanded");
    elt.querySelector(".form-x-column .clickable").onclick = () => elt.classList.toggle("expanded");
});
