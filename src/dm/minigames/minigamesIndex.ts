import { EasyQuizMachine } from "./easyQuiz"
import { WordXLettersMachine } from "./wordXLetters"
import { GuessNameMachine } from "./guessName"
import type { MiniGame} from "../../types";
import {easyQuizQuestions, imgGuessName} from "./minigamesData"

export const MiniGames : MiniGame[] = [
  {
    id: "1",
    name: "Bearly know it quiz",
    machine: EasyQuizMachine,
    rules: `each player will be prompted with an individually randomized yes or no question,  <break strength="weak" /> you will get 3 points if you get it correct <break strength="weak" /> `,
    questions: easyQuizQuestions
  },
  {
    id: "2",
    name: "Bearly passing names",
    machine: WordXLettersMachine,
    rules: ""
  },
  {
    id: "3",
    name: "Bearly named",
    machine: GuessNameMachine,
    rules: `You will take in turn to tell me what the name of my friends are, <break strength="weak" /> 
    you have to follow the numbered sequence of bears, <break strength="weak" /> 
    if the name is correct you will move on to the next teddybear but if the name is wrong it's the next players turn <break strength="weak" />
    and they will have to start from the beginning. <break strength="weak" /> 
    The first player to correctly name all teddybears in a sequence gets 5 points`,
    imgs: imgGuessName
  }
]