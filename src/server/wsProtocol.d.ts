export type WSControlMessageIncoming = 
    {op: "load-data", url?: string} | 
    {op: "retry-load-data"} |
    {op: "build-data", sggog_addr: string?, fast_mode: boolean?} |
    {op: "reset"}

/*
Info messages : added to operation logs
State messages : changes the state if null status, ends the operation (nullify state) and adds to log if non-null status
*/
export type OperationFeedbackStatus = "success" | "error";
export type OperationFeedbackMode = "state" | "info";
export type OperationFeedback = {mode: OperationFeedbackMode} & ({status: OperationFeedbackStatus, message?: string} | {status: null, message: string});
export type OperationFeedbackMessage = {feedback: OperationFeedback | OperationFeedback[]};

export type DataStatus = 
    {mode: "nothing-loaded"} |
    {mode: "event-set", slug: string} | //means no data found
    {mode: "data-loaded", slug: string, eventInfo: {numEntrants: number, name: string}};
export type OperationState = {busy: boolean, currentOperation: string?};
export type Status = {data?: DataStatus, operationState?: OperationState};
export type WSControlMessageOutcoming = 
    ({type: "operation-feedback"} & OperationFeedbackMessage) |
    ({type: "status"} & Status);


/*
export type OperationFeedback = {type: "status" | "info", }
export type OperationFeedbackStatus = "error" | "status" | "info" | "success";
export type OperationFeedback = {type: "operation-feedback", status: OperationFeedbackStatus, message?: string}
*/