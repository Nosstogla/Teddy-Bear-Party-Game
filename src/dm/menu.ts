import { assign, createActor, setup } from "xstate";
import { speechstate } from "speechstate";
import { createBrowserInspector } from "@statelyai/inspect";
import type { DMContext, DMEvents} from "../types";
import { speechActions } from "./speechActions";
import { settings} from "./speechConfig";
import { MiniGames } from "./minigames/minigamesIndex"
import { WordXLettersMachine } from "./minigames/wordXLetters";
import { EasyQuizMachine } from "./minigames/easyQuiz";
import { GuessNameMachine } from "./minigames/guessName";
import { createPlayers, ssmlStrings, backgroundAudio, getName, fadeAudio} from "../helperFunctions";
import * as sdk from "microsoft-cognitiveservices-speech-sdk";
import { KEY } from "../keys";

//export const speechConfig = sdk.SpeechConfig.fromSubscription(KEY, "switzerlandnorth");
export const speechConfig = sdk.SpeechConfig.fromSubscription(KEY, "norwayeast")
const inspector = createBrowserInspector();

const menuMachine = setup
(
  {
    actors: {
    EasyQuizMachine: EasyQuizMachine,
    WordXLettersMachine: WordXLettersMachine,
    GuessNameMachine: GuessNameMachine
    },
    types: 
      {
        context: {} as DMContext,
        events: {} as DMEvents,
      },
      actions: { 
              ...speechActions,                
            "azure.speakSSML": ({ self }, params: { ssml: string }) => {
                      const synthesizer = new sdk.SpeechSynthesizer(speechConfig);
                      synthesizer.speakSsmlAsync(
                        params.ssml,
                        (result) => {
                          if (result.reason === sdk.ResultReason.SynthesizingAudioCompleted) {
                            console.log("SSML successful.");
                            self.send({ type: "SPEAK_COMPLETE" }); // We need to send SPEAK_COMPLETE event for speechstate
                          } else {
                            console.error("SSML failed. Error is:", result.errorDetails);
                          }
                          synthesizer.close();
                        },
                  );
                },
                }
  }
)

.createMachine({
  
  context: ({ spawn }) => 
    (
      {
        spstRef: spawn(speechstate, { input: settings }),
        lastResult: null,
        interpretation: null,
        players: [],
        //players: [{id: "",  name: "", score: 0,}], 
        currentMiniGameIndex: 0,
        currentPlayerIndex: 0
      }
    ),
  
    id: "main",
    initial: "Prepare",
    states: 
      {
        Prepare: 
          {
            entry: ({ context }) => context.spstRef.send({ type: "PREPARE" }),
            on: { ASRTTS_READY: "WaitToStart" },
          },

        WaitToStart: 
          {
            id: "WaitToStart",
             entry: assign(() => ({
              players: [],
              currentPlayerIndex: 0,
              lastResult: null,
              interpretation: null,
              currentMiniGameIndex: 0,
            })),
            on: 
              { 
                CLICK: "PartyGame", 
              },
          },
        
        PartyGame: {
          id: "PartyGame",
          initial: "Menu",
          states: {

          Hist: 
          {
          type: "history",
          history: "shallow",
          },

          Menu: 
            {
              id: "Menu",
              initial: "Prompt",
              entry: () => {backgroundAudio.play().catch(err => console.warn("Audio play failed:", err));},
              on: 
                {
                  LISTEN_COMPLETE: 
                  [
                    { target: "#AskPlayers", guard: ({ context }) => context.lastResult !== null },
                    { target: "#NoInput", guard: ({ context }) => !context.lastResult || !context.interpretation }
                  ],
                },

              states: 
                {
                  Prompt: 
                    {
                      entry: {
                      type: "azure.speakSSML",
                          params: { 
                            ssml: 
                              `${ssmlStrings.start} 
                              ${ssmlStrings.styleStart}
                              Welcome to voice-only partygame! My name is Ted and I will be your host for the game.
                              <break strength="strong" />
                              Let me know when you are ready to start
                              ${ssmlStrings.styleEnd}
                              ${ssmlStrings.end}`,},
                      },
                      on: { SPEAK_COMPLETE: "Ask" },
                    },

                  Ask: 
                  {
                    entry: 
                      { type: "spst.listen" },
                    on: 
                      {
                        RECOGNISED:
                          {
                            actions: assign(({ event}) => 
                              {
                                return { lastResult: event.value, 
                                  interpretation: event.nluValue, }; 
                              }),
                          },
                        ASR_NOINPUT: 
                          {
                            actions: assign({ lastResult: null }),
                          },
                      },
                  },
                },
          },

          SetUpPlayers: {
            id: "SetUpPlayers",
            initial: "Route",
            states: {
              Route: {
                  always: [
                    {
                        target: "AskPlayers",
                        guard: ({ context }) => !context.players || context.players.length === 0,
                      },

                      {
                        target: "AskNames",
                       guard: ({ context }) => context.players.some(p => !p.name || p.name.trim() === ""),
                      },

                      {
                        target: "#PrePlayGame",
                      },
                  ],
                  },

              AskPlayers: 
              {
                id: "AskPlayers",
                initial: "Prompt",
                entry: () => console.log("AskPlayers entry triggered!"),
                on: 
                  {
                    LISTEN_COMPLETE: 
                    [
                    { 
                      target: "#NoInput",
                      guard: ({ context }) => !context.lastResult || !context.interpretation, 
                    },
                    { 
                    target: "#Errorhandling",
                    guard: ({ context }) => !context.interpretation?.entities.find(e => e.category === "number_of_players"),
                    },
                    {
                    target: "Route",
                    guard: ({ context }) => (context.players?.length || 0) > 0
                    },
                    ],
                  },

                states: 
                  {
                    Prompt: 
                      {
                          entry: {
                            type: "azure.speakSSML",
                            params: {
                            ssml: `${ssmlStrings.start}
                            ${ssmlStrings.styleStart}
                            How many players are playing?
                            ${ssmlStrings.styleEnd}
                            ${ssmlStrings.end}`,
                            },
                          },
                        on: { SPEAK_COMPLETE: "Ask" },
                      },

                    Ask: 
                    {
                      entry: 
                        { type: "spst.listen" },
                      on: 
                        {
                          RECOGNISED:
                            {
                              actions: assign(({ event }) => ({
                              lastResult: event.value,
                              interpretation: event.nluValue,
                              players: createPlayers(event.nluValue),
                              currentPlayerIndex: 0
                            })),
                            },
                          ASR_NOINPUT: 
                            {
                              actions: assign({ lastResult: null }),
                            },
                        },
                    },
                  },
              },

              AskNames: 
              {
                id: "AskNames",
                initial: "Prompt",
                entry: () => console.log("AskNames entry triggered!"),
                on: {
                  LISTEN_COMPLETE: [
                    { 
                      target: "#NoInput",
                      guard: ({ context }) => !context.lastResult || !context.interpretation, 
                    },
                    { 
                      target: "#Errorhandling",
                      guard: ({ context }) =>  context.players?.[context.currentPlayerIndex ?? 0]?.name === undefined || context.players?.[context.currentPlayerIndex ?? 0].name === null,
                    },
                    {
                      guard: ({ context }) => (context.currentPlayerIndex ?? 0) < ((context.players?.length ?? 0) - 1),
                      actions: assign({currentPlayerIndex: ({ context }) => (context.currentPlayerIndex ?? 0) + 1
                    }),
                      target: ".Prompt" 
                    },
                    {
                      target: "Route"
                    }
                  ]
                },
                states: 
                  {
                    Prompt: 
                      {
                        entry: {
                            type: "azure.speakSSML",
                            params: ({ context }) => ({
                            ssml: 
                            `${ssmlStrings.start}
                            ${ssmlStrings.styleStart}
                            What's the name of ${context.players[context.currentPlayerIndex ?? 0].id}?
                            ${ssmlStrings.styleEnd}
                            ${ssmlStrings.end}`,
                            }),
                        },
                        on: { SPEAK_COMPLETE: "Ask" },
                      },

                    Ask: 
                    {
                      entry: 
                        { type: "spst.listen" },
                      on: 
                        {
                          RECOGNISED:
                            {  
                            actions: assign(({ context, event }) => {
                            return {
                              lastResult: event.value,
                              interpretation: event.nluValue,
                                players: context.players?.map((p, index) =>
                                  index === context.currentPlayerIndex
                                    ? { ...p, name: getName(event.nluValue) }
                                    : p
                                )
                            };
                          })
                            },
                          ASR_NOINPUT: 
                            {
                              actions: assign({ lastResult: null }),
                            },
                        },
                    },
                  },
              },
            }  
          },

          PrePlayGame: 
          {
            id: "PrePlayGame",
            initial: "Prompt",
            entry: () => console.log("PrePlayGame entry triggered!"),
            states: 
              {
                Prompt: 
                  {
                    entry: {
                        type: "azure.speakSSML",
                        params: {
                        ssml: `${ssmlStrings.start}
                        ${ssmlStrings.styleStart}
                        Alright let's get this party started   
                        ${ssmlStrings.styleEnd}
                        ${ssmlStrings.end}`,
                        },
                    },
                    on: { SPEAK_COMPLETE: "WaitBeforeNext" },
                  },

                  // Delay state
                  WaitBeforeNext: {
                    after: {
                        3000:   // 3 second pause
                        {
                            target: "#PlayMiniGame",
                        },  
                    }
                  },
              },
          },

          PlayMiniGame: {
          id: "PlayMiniGame",
          initial: "EasyQuizGame",
          entry: () => {
          fadeAudio(backgroundAudio, 0.1, 1000)
        },
          states: { 
            EasyQuizGame: {
              id: "EasyQuizGame",
              invoke: {
              src: EasyQuizMachine,
              input: ({ context }) => ({
                players: context.players,
                currentMiniGame: MiniGames[0]
              }),
              onDone: {
                target: "#ScoreBoard.WaitBeforeNext",
                actions: assign({
                  currentMiniGameIndex: (context) => (context.context.currentMiniGameIndex ?? 0) + 1,
                  players: (_context, event:any) => event.data
                })
              }
            },
              },
              WordXLetterGame: {
              id: "WordXLetterGame",
              invoke: {
                src: "WordXLettersMachine", 
                input: ({ context }) => ({
                  players: context.players,
                  currentMiniGame: MiniGames[1]
                }),
              onDone: {
                exit: console.log(),
                    target: "#ScoreBoard.WaitBeforeNext",
                    actions: assign({
                    currentMiniGameIndex: (context) => (context.context.currentMiniGameIndex ?? 0) + 1,
                    //players: ({ event }) => (event as { output: Player[] }).output
                  })
                }
              }
              },
              GuessNameGame: {
              id: "GuessNameGame",
              invoke: {
                src: "GuessNameMachine", 
                input: ({ context }) => ({
                  players: context.players,
                  currentMiniGame: MiniGames[2]
                }),
              onDone: {
                exit: console.log(),
                    target: "#Winner",
                    actions: assign({
                    currentMiniGameIndex: (context) => (context.context.currentMiniGameIndex ?? 0) + 1, 
                    //players: ({ event }) => (event as { output: Player[] }).output
                  })
                }
              }
              }
              }
          },
                  
          ScoreBoard: 
          {
            id: "ScoreBoard",
            initial: "Prompt",
            entry: ({ context }) => {
              console.log(
                `ScoreBoard entry triggered! ${context.players?.map(p => `${p.name}: ${p.score} points`).join(", ")}`
              );
            },
            states: 
              {
                Prompt: 
                  {
                      entry: {
                          type: "azure.speakSSML",
                          params: ({ context }) => ({
                          ssml: `${ssmlStrings.start}
                          ${ssmlStrings.styleStart}
                          Lets look at the scoreboard ${context.players.map(p => `${p.name}: ${p.score} points`).join(', ')} 
                          ${ssmlStrings.styleEnd}
                          ${ssmlStrings.end}`,
                          }),
                      },
                    on: { SPEAK_COMPLETE: "WaitBeforeNext" },
                  },
                  // Delay state
                  WaitBeforeNext: { 
                    after: {
                        3000:   // 3 second pause
                        [
                        { 
                          target: "#PlayMiniGame.EasyQuizGame",
                          guard: ({ context }) => context.currentMiniGameIndex === 0, 
                        },
                        { 
                          target: "#PlayMiniGame.WordXLetterGame",
                          guard: ({ context }) => context.currentMiniGameIndex === 1, 
                        },
                        { 
                          target: "#PlayMiniGame.GuessNameGame",
                          guard: ({ context }) => context.currentMiniGameIndex === 2, 
                        },
                        ],  
                        
                    }
                  },

              },
          },

          Winner: 
        {
          id: "Winner",
          initial: "Prompt",
          entry: () => console.log("Winner entry triggered!"),
          states: 
            {
              Prompt: 
                {
                    entry: {
                        type: "azure.speakSSML",
                        params: ({ context }) => ({
                        ssml: `${ssmlStrings.start}
                        ${ssmlStrings.styleStart}
                        Alright know we have played all of our games, lets see whos the winner, 
                        drumroll ${[...context.players].sort((a,b) => b.score - a.score)[0].name} 
                        you have won with ${[...context.players].sort((a,b) => b.score - a.score)[0].score} points
                        congratulations
                        ${ssmlStrings.styleEnd}
                        ${ssmlStrings.end}`,
                        }),
                    },
                  on: { SPEAK_COMPLETE: "WaitBeforeNext" }, //TODO skapa denna delay, eller ska det vara fråga om att spela igen eller bara delay och sedan till menu och nollställa allt
                },
                // Delay state
                  WaitBeforeNext: {
                    after: {
                        3000:   // 3 second pause
                        [
                        { 
                          target: "#WaitToStart",
                        },
                        ],  
                        
                    }
                  },

            },
          },
        }
        },

        NoInput: 
          {
            id: "NoInput",
            entry: {
            type: "azure.speakSSML",
                params: { ssml: `
                    ${ssmlStrings.start}
                    ${ssmlStrings.styleStart}
                    I can't hear you
                    ${ssmlStrings.styleEnd}
                    ${ssmlStrings.end}`,},
            },
            after: {
                    3000:   // 3 second pause
                    {
                        target: "#PartyGame.Hist"
                    }  
                }
          },

        Errorhandling: 
          {
            id: "Errorhandling",
            entry: {
            type: "azure.speakSSML",
                params: { ssml: `
                    ${ssmlStrings.start}
                    ${ssmlStrings.styleStart}
                    Sorry i didn't get that
                    ${ssmlStrings.styleEnd}
                    ${ssmlStrings.end}`,},
            },
            after: {
                    3000:   // 3 second pause
                    {
                        target: "#PartyGame.Hist"
                    }
                    
                }
          },
      },
});


export const dmActor = createActor(menuMachine, {inspect: inspector.inspect,}).start();


dmActor.subscribe((state) => {
  console.group("State update");
  console.log("State value:", state.value);
  console.log("State context:", state.context);
  console.log("State context interpretation:", state.context.interpretation);
  console.log("State context interpretation entities:", state.context.interpretation?.entities);
  console.groupEnd();
});


export function setupButton(element: HTMLButtonElement) 
{
  element.textContent = "Click to start";
  
  element.addEventListener("click", () => {
    dmActor.send({ type: "CLICK" });
  });
  dmActor.subscribe((snapshot) => 
    {
      const meta: { view?: string } = Object.values(
        snapshot.context.spstRef.getSnapshot().getMeta(),
      )[0] || {
        view: undefined,
      };
      element.innerHTML = `${meta.view}`;
    });
}
