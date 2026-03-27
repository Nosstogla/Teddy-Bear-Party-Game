import { assign, setup } from "xstate";
import { speechstate } from "speechstate";
import type { DMContext, DMEvents } from "../../types";
import { KEY } from "../../keys";
import { speechActions } from "../speechActions";
import { settings} from "../speechConfig";
import { ssmlStrings} from "../../helperFunctions";
import { getName, renderBears, isBearAnswerCorrect } from "../../helperFunctions";
import * as sdk from "microsoft-cognitiveservices-speech-sdk";
//export const speechConfig = sdk.SpeechConfig.fromSubscription(KEY, "switzerlandnorth");
export const speechConfig = sdk.SpeechConfig.fromSubscription(KEY, "norwayeast")
export const GuessNameMachine = setup
(
  {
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
      entry: ({ self }) => {
    self.subscribe((state) => {
        console.group("GuessName state update");
        console.log("State value:", state.value);
        console.log("State context:", state.context);
        console.log("State context interpretation:", state.context.interpretation);
        console.log("State context interpretation entities:", state.context.interpretation?.entities);
        console.log("State context spstref:", state.context.spstRef);
        console.groupEnd();
        });
  },

    context: ({spawn, input }: { spawn: any; input?: any }): DMContext => ({
    spstRef: spawn(speechstate, { input: settings }),
    players: input?.players || [],
    currentMiniGame: input?.currentMiniGame || undefined,
    currentPlayerIndex: 0,
    ready: undefined,       
    lastResult: null,
    interpretation: null,
    yes_no: undefined,
    usedWords: new Set<string>(),
    lastWord: undefined,
    }),
    
    initial: "Prepare",
    states: {
        
        Prepare: 
          {
            entry: ({ context }) => context.spstRef.send({ type: "PREPARE" }),
            on: { ASRTTS_READY: "#Rules" },
          },

        MiniGame: {
            id: "MiniGame",
            initial: "Rules",
                entry: ({context}) => {
                const ui = document.querySelector<HTMLDivElement>("#bearGameUI");
                if (ui) ui.style.display = "block";
                if (context.currentMiniGame) renderBears(context.currentMiniGame?.currentImg ?? 0, context.currentMiniGame);
              },
            states: {
                Hist: {
                    type: "history",
                    history: "deep",
                    },

                Rules: 
                {
                id: "Rules",
                initial: "Prompt",
                on: 
                {
                LISTEN_COMPLETE: 
                [
                    {target: "#GameLoop", guard: ({ context }) => context.lastResult !== null  },
                    {target: "#NoInput", guard: ({ context }) => !context.lastResult || !context.interpretation,},
                ],
                },
                states: 
                    {
                    Prompt: {
                            entry: {
                            type: "azure.speakSSML",
                                params: ({ context }) => ({ ssml: `${ssmlStrings.start}>
                                This minigame is called ${context.currentMiniGame?.name},<break strength="weak" />  ${context.currentMiniGame?.rules}, let me know when you are ready to start?
                                    ${ssmlStrings.end}`,}),
                            },
                        on: {
                            SPEAK_COMPLETE: "Ask"
                        }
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
                                    interpretation: event.nluValue,
                                };   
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
                
                GameLoop: {
                id: "GameLoop",
                initial: "PlayerTurn",
                states: {
                    PlayerTurn: {
                    initial: "Prompt",
                    states: {
                        Prompt: {
                        entry: [
                            {
                            type: "azure.speakSSML",
                            params: ({ context }) => ({
                                ssml: `${ssmlStrings.start}
                                        ${context.players?.[context.currentPlayerIndex ?? 0].name}, your turn!
                                        ${ssmlStrings.end}`
                            })
                            }
                            ],
                            on: { SPEAK_COMPLETE: "Ask" }
                            },

                        Ask: {
                            entry: [
                            assign(({ context }) => {
                                return context;
                            }),
                            ({ context }) => {
                                renderBears(context.currentMiniGame?.currentImg ?? 0, context.currentMiniGame!);
                            },
                            { type: "spst.listen" }
                            ],
                        on: {
                            RECOGNISED: {
                            target: "Validate",
                            actions: assign(({ event }) => {
                                return {
                                lastResult: event.value,
                                interpretation: event.nluValue,
                                lastWord: getName(event.nluValue),
                                };
                            })
                            },
                            ASR_NOINPUT: { target: "#NoInput" }
                        }
                        },

                        Validate: {
                        entry: assign(({ context }) => {
                            renderBears(context.currentMiniGame?.currentImg ?? 0, context.currentMiniGame!);

                            return {
                                currentMiniGame: {
                                ...context.currentMiniGame!,
                                lastAnswerIndex: context.currentMiniGame?.currentImg ?? 0,
                                lastAnswerCorrect: isBearAnswerCorrect(context.lastWord, context.currentMiniGame!, context.currentMiniGame?.currentImg ?? 0),
                                }
                            };
                        }),
                        always: [
                            {
                            guard: ({ context }) => {return isBearAnswerCorrect(context.lastWord, context.currentMiniGame!, context.currentMiniGame?.currentImg ?? 0);},
                            target: "CorrectAnswer",
                            },
                            {
                            target: "WrongAnswer",
                            }
                        ]
                        },

                        CorrectAnswer: {
                        entry: { 
                            type: "azure.speakSSML",
                            params: ({ context }) => ({
                            ssml: `${ssmlStrings.start}
                                    ${context.lastWord}, is correct!
                                    ${ssmlStrings.end}`
                            
                            })
                        },
                        on: { 
                            SPEAK_COMPLETE: {
                            target: "#WaitBeforeCorrectNext",
                            actions: assign(({ context }) => {
                                return {
                                    currentMiniGame: {
                                    ...context.currentMiniGame!,
                                    currentImg: (context.currentMiniGame!.currentImg ?? 0) + 1
                                    }
                                }
                            })
                            }
                        }
                        },

                        WrongAnswer: {
                        entry: { 
                            type: "azure.speakSSML",
                            params: ({ context }) => ({
                            ssml: `${ssmlStrings.start}
                                    ${context.lastWord}, is not the correct answer!
                                    ${ssmlStrings.end}`
                            })
                        },
                        on: {
                        SPEAK_COMPLETE: {
                            target: "#WaitBeforeNext",
                            actions: assign(({ context }) => {
                            return {
                                currentPlayerIndex: ((context.currentPlayerIndex ?? 0) + 1) % context.players!.length,
                                currentMiniGame: {
                                    ...context.currentMiniGame!,
                                    currentImg: 0 
                                }
                            }
                            })
                        }
                        }
                        },

                }
            }
        }
                },

                NextPlayer: {
                id: "NextPlayer",
                entry: assign(({ context }) => ({
                    currentPlayerIndex:
                        ((context.currentPlayerIndex ?? 0) + 1) %
                        (context.players?.length ?? 1)
                })),
                always: "#GameLoop.PlayerTurn"
                },
           
                },

        },

        Score: { 
        id: "Score",
        initial: "Prompt",
        entry: assign(({ context }) => {
            const players = [...(context.players)];
            if (players[context.currentPlayerIndex ?? 0]) {
            players[context.currentPlayerIndex ?? 0] = {
                ...players[context.currentPlayerIndex ?? 0],
                score: (players[context.currentPlayerIndex ?? 0].score ?? 0) + 5
            };
            }

            return {
                players
            };
            }),
            states: {
                Prompt: {
                entry: {
                    type: "azure.speakSSML",
                    params: ({ context }) => ({
                        ssml: `${ssmlStrings.start}
                                ${context.players?.[context.currentPlayerIndex]?.name}, you are the winner and get 5 points!
                                ${ssmlStrings.end}`
                        })
                },
                on: { SPEAK_COMPLETE: "#WaitBeforeEndGame" }
                }
            }
        },

        WaitBeforeNext: {
                id: "WaitBeforeNext",
                entry: ({ context }) => {
                console.log("currentImg:", context.currentMiniGame?.currentImg);
                console.log("imgs length:", context.currentMiniGame?.imgs?.length);
                },
                after: {
                    3000: [  // 3 second pause
                    {
                    //When comes from wrong end up here
                    target: "#MiniGame.GameLoop.PlayerTurn.Prompt",
                    },
                    ]
                }
        },

        WaitBeforeCorrectNext: {
        entry: ({ context }) => {
        console.log("currentImg:", context.currentMiniGame?.currentImg);
        console.log("imgs length:", context.currentMiniGame?.imgs?.length);
        },
        id: "WaitBeforeCorrectNext",
        after: {
            3000: [  // 3 second pause
                {
                guard: ({ context }) => (context.currentMiniGame?.currentImg ?? 0) >= (context.currentMiniGame?.imgs?.length ?? 0),
                target: "#Score",
                },
                {
                target: "#MiniGame.GameLoop.PlayerTurn.Ask",
                },
            ]
        }
        },

        WaitBeforeEndGame: {
        id: "WaitBeforeEndGame",
        after: {
            3000: [  // 3 second pause
                {
                    target: "#EndGame",
                },
            ]
        }
        },

        EndGame: {
        id: "EndGame",
        type: "final",
          entry: ({  }) => {
          console.log("BearGame reached EndGame");
          const ui = document.querySelector<HTMLDivElement>("#bearGameUI");
          if (ui) ui.style.display = "none";
        },
        data: (context: DMContext) => ({
            players: context.players,
        })
        },

        NoInput: {
            id: "NoInput",
            entry: {
            type: "azure.speakSSML",
                params: { ssml: `${ssmlStrings.start}
                    I can't hear you
                    ${ssmlStrings.end}`,},
            },
            after: {
                    3000:   // 3 second pause
                    {
                        target: "#MiniGame.Hist"
                    }
                    
                }
        }
}
})