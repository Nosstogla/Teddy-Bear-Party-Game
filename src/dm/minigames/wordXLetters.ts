import { assign, setup } from "xstate";
import { speechstate } from "speechstate";
import type { DMContext, DMEvents } from "../../types";
import { KEY } from "../../keys";
import { speechActions } from "../speechActions";
import { settings } from "../speechConfig";
import { getName } from "../../helperFunctions";
import { renderPlayerTimes, ssmlStrings } from "../../helperFunctions";
import * as sdk from "microsoft-cognitiveservices-speech-sdk";

//export const speechConfig = sdk.SpeechConfig.fromSubscription(KEY, "switzerlandnorth");
export const speechConfig = sdk.SpeechConfig.fromSubscription(KEY, "norwayeast")
export const WordXLettersMachine = setup({
  types: {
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
            self.send({ type: "SPEAK_COMPLETE" });
          } else {
            console.error("SSML failed. Error:", result.errorDetails);
          }
          synthesizer.close();
        }
      );
    },
  }
})
.createMachine({
  entry: ({ self }) => {
    self.subscribe((state) => {
      console.group("WordXLetters state update");
      console.log("State value:", state.value);
      console.log("State context:", state.context);
      console.groupEnd();
     });

    setInterval(() => {
      const state = self.getSnapshot();
      const players = state.context.players;
      const currentIndex = state.context.currentPlayerIndex ?? 0;
      const stateValue = state.value as any;

      if (state.context.players?.length) {
        const isActiveTurn = !!stateValue.MiniGame?.GameLoop?.PlayerTurn;
        renderPlayerTimes(players, currentIndex, isActiveTurn ? state.context.turnStartTime : 0);
      }
    }, 200);
    
  },

  context: ({ spawn, input }: { spawn: any; input?: any }): DMContext => ({
    spstRef: spawn(speechstate, { input: settings }),
    players: input?.players || [],
    currentMiniGame: input?.currentMiniGame || undefined,
    currentPlayerIndex: 0,
    ready: undefined,
    lastResult: null,
    interpretation: null,
    yes_no: undefined,
    usedWords: new Set<string>(),
    turnStartTime: 0,
    lastWord: undefined,
  }),

  initial: "Prepare",
  states: {
    Prepare: {
      entry: ({ context }) => context.spstRef.send({ type: "PREPARE" }),
      on: { ASRTTS_READY: "#Rules" },
    },

    MiniGame: {
      id: "MiniGame",
      initial: "Rules",
      entry: () => {
        const ui = document.querySelector<HTMLDivElement>("#xLetterGameUI");
        if (ui) ui.style.display = "block";
      },
      states: {
        Rules: {
          id: "Rules",
          initial: "Prompt",
          entry: assign(({ context }) => ({
            yes_no: undefined,
            ready: undefined,
            currentMiniGame: {
              ...context.currentMiniGame!,
              xLetterWord: Math.floor(Math.random() * 3) + 3,
            },
          })),
          on: {
            LISTEN_COMPLETE: [
              { target: "#GameLoop", guard: ({ context }) => context.lastResult !== null },
              { target: "#NoInput", guard: ({ context }) => !context.lastResult || !context.interpretation },
            ],
          },
          states: {
            Prompt: {
              entry: {
                type: "azure.speakSSML",
                params: ({ context }) => ({
                  ssml: `${ssmlStrings.start}
                  This minigame is called ${context.currentMiniGame?.name} <break strength="weak" />
                  each player will take in turn to say a ${context.currentMiniGame?.xLetterWord}-letter teddybear-name <break strength="weak" />
                  once you have said a ${context.currentMiniGame?.xLetterWord}-letter teddybear-name your time will stop and pass on to the next player. 
                  <break strength="weak" />You are not allowed to repeat names.
                  <break strength="weak" />Let me know when you are ready to start.
                  ${ssmlStrings.end}`,
                }),
              },
              on: { SPEAK_COMPLETE: "Ask" }
            },
            Ask: {
              entry: { type: "spst.listen" },
              on: {
                RECOGNISED: {
                  actions: assign(({ event }) => ({
                    lastResult: event.value,
                    interpretation: event.nluValue,
                  })),
                },
                ASR_NOINPUT: {
                  target: "#NoInput",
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
                  entry: {
                    type: "azure.speakSSML",
                    params: ({ context }) => ({
                      ssml: `${ssmlStrings.start}${context.players?.[context.currentPlayerIndex ?? 0].name}, your turn!${ssmlStrings.end}`
                    })
                  },
                  on: { SPEAK_COMPLETE: "Ask" }
                },

                Ask: {
                  entry: [
                    assign({ turnStartTime: () => Date.now() }),
                    { type: "spst.listen" }
                  ],
                  on: {
                    RECOGNISED: {
                      target: "Validate",
                      actions: assign(({ context, event }) => {
                        const now = Date.now();
                        const players = [...context.players];
                        const elapsed = context.turnStartTime ? now - context.turnStartTime : 0;
                        players[context.currentPlayerIndex ?? 0] = {
                          ...players[context.currentPlayerIndex ?? 0],
                          time: (players[context.currentPlayerIndex ?? 0].time ?? 60000) - elapsed
                        };

                        return {
                          lastResult: event.value,
                          interpretation: event.nluValue,
                          lastWord: getName(event.nluValue),
                          players,
                          turnStartTime: now,
                        };
                      })
                    },
                    ASR_NOINPUT: { target: "#NoInput" }
                  }
                },

                Validate: {
                  always: [
                    {
                      guard: ({ context }) => context.players.length === 1,
                      target: "#Score",
                      actions: assign(({ context }) => ({
                        players: context.players.map((p, i) =>
                          i === 0 ? { ...p, time: 0, score: (p.score ?? 0) + 5 } : p
                        )
                      }))
                    },
                    {
                      guard: ({ context }) => (context.players?.[context.currentPlayerIndex!]?.time ?? 0) <= 0,
                      target: "#EliminatePlayer",
                    },
                    {
                      guard: ({ context }) =>
                        context.usedWords?.has(context.lastWord ?? "") ?? false,
                      target: "AlreadyUsed",
                    },
                    {
                      guard: ({ context }) =>
                        context.lastWord?.length !== context.currentMiniGame?.xLetterWord,
                      target: "WrongLength",
                    },
                    {
                      target: "#NextPlayer",
                      actions: assign(({ context }) => {
                        const newSet = new Set(context.usedWords ?? []);
                        if (context.lastWord) newSet.add(context.lastWord);
                        return { usedWords: newSet };
                      }),
                    },
                  ],
                },

                AlreadyUsed: {
                  entry: {
                    type: "azure.speakSSML",
                    params: ({ context }) => ({
                      ssml: `${ssmlStrings.start}${context.lastWord} has already been used!${ssmlStrings.end}`
                    })
                  },
                  on: { SPEAK_COMPLETE: "Ask" }
                },

                WrongLength: {
                  entry: {
                    type: "azure.speakSSML",
                    params: ({ context }) => ({
                      ssml: `${ssmlStrings.start}${context.lastWord} is not a ${context.currentMiniGame?.xLetterWord}-letter name!${ssmlStrings.end}`
                    })
                  },
                  on: { SPEAK_COMPLETE: "Ask" }
                },
              }
            }
          }
        },

        NextPlayer: {
          id: "NextPlayer",
          entry: assign(({ context }) => ({
            currentPlayerIndex: ((context.currentPlayerIndex ?? 0) + 1) % (context.players?.length ?? 1)
          })),
          always: "#GameLoop.PlayerTurn"
        },

        EliminatePlayer: {
          id: "EliminatePlayer",
          entry: assign(({ context }) => ({
            players: context.players!.filter((_, i) => i !== context.currentPlayerIndex),
            currentPlayerIndex: 0,
          })),
          always: [
            {
              target: "#Score",
              guard: ({ context }) => (context.players!.length ?? 0) === 1,
              actions: assign(({ context }) => ({
                players: context.players!.map((p, i) =>
                  i === 0 ? { ...p, score: (p.score ?? 0) + 5 } : p
                )
              }))
            },
            { target: "#GameLoop" }
          ]
        },

        Hist: { type: "history", history: "deep" },
      }
    },

    Score: {
      id: "Score",
      initial: "Prompt",
      states: {
        Prompt: {
          entry: {
            type: "azure.speakSSML",
            params: ({ context }) => ({
              ssml: `${ssmlStrings.start}${context.players?.[0]?.name}, you are the winner and get 5 points!${ssmlStrings.end}`
            })
          },
          on: { SPEAK_COMPLETE: "WaitBeforeNext" }
        },
        WaitBeforeNext: { after: { 3000: "#EndGame" } }
      }
    },

    EndGame: {
      id: "EndGame",
      type: "final",
      entry: () => {
        const ui = document.querySelector<HTMLDivElement>("#xLetterGameUI");
        if (ui) ui.style.display = "none";
        console.log("WordXLetters reached EndGame");
      },
      data: (context: DMContext) => ({
        players: context.players //Just the winner being sent back?!
      })
    },

    NoInput: {
      id: "NoInput",
      entry: {
        type: "azure.speakSSML",
        params: { ssml: `${ssmlStrings.start}I can't hear you${ssmlStrings.end}` }
      },
      after: { 3000: { target: "#MiniGame.Hist" } }
    },
  }
});