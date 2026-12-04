export class InvalidMessageError extends Error {
    constructor (message){
        super(message);
    }
}

/**
 * @typedef {{name: string, body: (...args) => WSCommand}} Operation
 * @typedef {import("../../src/server/wsProtocol").OperationFeedbackStatus} Status
 */
export class OperationManager {
    /**@type {Operation?}*/
    #operation;
    /**@type {{text: string, status: Status?}[]}*/
    #logs = [];
    /**@type {string?}*/
    #currentState;

    /** @param {Operation} operation  */
    startOperation(operation){
        this.#operation = operation;
        this.#logs = [];
        this.#currentState = "Waiting for server response ...";
    }

    /** @param {Status?} status @param {string?} text */
    addLog(text, status){
        if (!text){
            if (!status) throw new InvalidMessageError("Got a feedback message with no text nor status");
            text = status == "success" ? "Success" : "Error"
        }

        this.#logs.push({status, text});
    }

    /** @param {string?} text @param {Status?} status  */
    setState(text, status){
        if (status){
            this.#currentState = "";
            this.addLog(text, status);
        } else {
            this.#currentState = text ?? "Server processing request ...";
        }
    }

    getStatusHTML(){
        if (!this.#operation) return "";

        console.log(this);

        if (this.#currentState){
            let result = `<span>${this.#operation.name} : ${this.#currentState}`;
            if (this.#logs.length > 0){
                result +=  "<ul>" + this.#logs.map(log => `<li class="${status2class(log.status)}">${log.text}</li>`).join("") + "</ul>"
            }
            return result + "</span>";
        } else {
            let statusHTML = "";
            let cssClass = "";
            if (this.#logs.length < 1) throw new InvalidMessageError("Invalid state : no state nor logs") //neither state nor logs = error
            if (this.#logs.length < 2){
                const log = this.#logs[0];
                statusHTML += this.#operation.name + " : " + log.text;
                cssClass = status2class(log.status);
            } else {
                let successes = false, errors = false;
                for (const log of this.#logs){  
                    let cssClass = "";
                    if (log.status == "success"){
                        cssClass = "success-message";
                        successes = true;
                    } else if (log.status == "error"){
                        cssClass = "error-message";
                        errors = true;
                    }
                    statusHTML += `<li class="${cssClass}"> ${log.text}</li>`;
                }

                statusHTML = this.#operation.name + " : <ul>" + statusHTML + "</ul>";

                cssClass = 
                    (successes && !errors) ? "success-message" : 
                    (errors && !successes) ? "error-message" : 
                    ""
            }

            return `<span class="${cssClass}">${statusHTML}</span>`
        }
    }
}

/** @param {Status?} status  */
function status2class(status){
    return status ? status + "-message" : "";
}