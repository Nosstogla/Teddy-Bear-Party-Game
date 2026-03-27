import type { Hypothesis, SpeechStateExternalEvent } from "speechstate";
import type { ActorRef } from "xstate";

export interface DMContext {
  spstRef: ActorRef<any, any>;
  lastResult: Hypothesis[] | null;
  interpretation: NLUObject | null;
  players: Player[];
  currentMiniGame?: MiniGame;
  currentPlayerIndex: number;
  currentMiniGameIndex?: number;
  ready?: Boolean;
  yes_no?: Boolean;
  usedWords?: Set<string>;
  lastWord?: string;
  turnStartTime?: number;
}

export interface MiniGame {
  id: string;
  name: string;
  machine: any;
  rules: string;
  questions?: Question[];
  currentQuestion?: Question;
  xLetterWord?: number;
  imgs?: Img[];
  currentImg?: number;
}
export interface Img {
  imgName?: string;
  imgString?: string;
  imgCorrectAnswer?: string[];
};

export interface Question {
  question: string;
  funfact?: string;
  correctAnswer: string[];
};

export interface Player {
  id: string;
  name?: string;
  score: number;
  time?: number;
}
export interface Entity { // This is the type of the entities array in the NLUObject. 
  category: string;
  text: string;
  confidenceScore: number;
  offset: number;
  length: number;
}

export interface Intent { // This is the type of the intents array in the NLUObject.
  category: string;
  confidenceScore: number;
}

export interface NLUObject { // This is the type of the interpretation in the DMContext.
  entities: Entity[];
  intents: Intent[];
  projectKind: string;
  topIntent: string;
}


export type DMEvents = SpeechStateExternalEvent | { type: "CLICK" } | { type: "DONE"; players: Player[] };
