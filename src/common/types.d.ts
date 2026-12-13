import { build } from "../build/build";

export type PlayerObject = {id: number, gamerTag: string};
export type StartGGSet = {}
export type Set = {id: number, slots: {score: number, players: {id: number}[]}[], winner: number, fullRoundText: string, completedAt: number, event: {name: string, tournament: {name: string}}}
export type h2hMatrix = {[id: number]: {[id: number]: Set[]}}
export type Data = Awaited<ReturnType<typeof build>>