import { assign, setup } from "xstate";
import { speechstate } from "speechstate";
import type { DMContext, DMEvents } from "../../types";
import { KEY } from "../../keys";
import { speechActions } from "../speechActions";
import { settings} from "../speechConfig";
import { getYesNo} from "../../helperFunctions";
import { getRandomQuestion, getScoreUpdate, getFeedbackSSML, ssmlStrings } from "../../helperFunctions";
import * as sdk from "microsoft-cognitiveservices-speech-sdk";
//export const speechConfig = sdk.SpeechConfig.fromSubscription(KEY, "switzerlandnorth");
export const speechConfig = sdk.SpeechConfig.fromSubscription(KEY, "norwayeast")
export const EasyQuizMachine = setup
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
        console.group("EasyQuiz state update");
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
    players: input?.players,
    currentMiniGame: input?.currentMiniGame || undefined,
    currentPlayerIndex: 0,
    ready: undefined,
    lastResult: null,
    interpretation: null,
    yes_no: undefined,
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
            states: {
                Rules: 
                {
                id: "Rules",
                initial: "Prompt",
                on: 
                {
                LISTEN_COMPLETE: 
                [
                    { target: "#StartGame", guard: ({ context }) => context.lastResult !== null },
                    {target: "#NoInput", guard: ({ context }) => !context.lastResult || !context.interpretation,},
                ],
                },
                states: 
                    {
                    Prompt: {
                    entry: {
                    type: "azure.speakSSML",
                        params: ({ context }) => ({ ssml: `${ssmlStrings.start}>
                        This minigame is called ${context.currentMiniGame?.name}, <break strength="weak" />  ${context.currentMiniGame?.rules}, let me know when you are ready to start?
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
                


NextPlayerReady: 
        {
        id: "NextPlayerReady",
        initial: "Prompt",
        on: 
        {
        LISTEN_COMPLETE: 
        [{ target: "#StartGame", guard: ({ context }) => context.lastResult !== null },
        {target: "#NoInput", guard: ({ context }) => !context.lastResult || !context.interpretation,},
        ],
        
        },

        states: 
            {
            Prompt: {
                entry: {
                type: "azure.speakSSML",
                
                    params: ({ context }) => (
                        console.log("Speaking for player:", context.players?.[context.currentPlayerIndex].name ),
                        { ssml: `${ssmlStrings.start}
                        Now it's ${context.players?.[context.currentPlayerIndex].name} turn, let me know when you are ready to start?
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
                            ready: getYesNo(event.nluValue)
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

StartGame: {
  id: "StartGame",
  initial: "Prompt",
  entry: assign(({ context }) => ({
  yes_no : undefined,
  ready: undefined,
  currentMiniGame: {
  ...context.currentMiniGame!,
  currentQuestion: getRandomQuestion(context.currentMiniGame?.questions || [])
  }
})),
  on: {
LISTEN_COMPLETE: [
  {
    target: "#NoInput",
    guard: ({ context }) => !context.lastResult || !context.interpretation,
  },
  {
    target: "#Errorhandling",
    guard: ({ context }) => getYesNo(context.interpretation!) === undefined
  },
  {
    target: "#Feedback",
    actions: assign(({ context }) => ({
      yes_no: getYesNo(context.interpretation!),
      players: getScoreUpdate(
        context.players || [],
        context.currentPlayerIndex ?? 0,
        getYesNo(context.interpretation!),
        context.currentMiniGame?.currentQuestion
      )
    }))
  }
]
  },
  states: {
    Prompt: {
     entry: {
            type: "azure.speakSSML",
                params: ({ context }) => ({ ssml: `${ssmlStrings.start}
                   So ${context.players?.[context.currentPlayerIndex].name}, ${context.currentMiniGame?.currentQuestion?.question}!
                    ${ssmlStrings.end}`,}),
            },
      on: { SPEAK_COMPLETE: "Ask" },
    },

    Ask: {
      entry: { type: "spst.listen" },
      on: {
        RECOGNISED: {
        actions: assign(({ event }) => ({
            lastResult: event.value,
            interpretation: event.nluValue,
        }))
        },
                ASR_NOINPUT: {
                actions: assign({ lastResult: null }),
                },
            },
            },

        },
        },

            Feedback: { 
            id: "Feedback",
            initial: "Prompt",
            states: {
                Prompt: {
                entry: {
                    type: "azure.speakSSML",
                    params: ({ context }) => ({
                    ssml: `${ssmlStrings.start}
                                ${getFeedbackSSML(
                                    context.players![context.currentPlayerIndex!],
                                    context.currentMiniGame!.currentQuestion!,
                                    context.yes_no!
                                )}
                                ${ssmlStrings.end}`,
                    }),
                },
                on: {
                    SPEAK_COMPLETE: "WaitBeforeNext"
                }
                },

                // Delay state
                WaitBeforeNext: {
                entry: assign(({ context }) => ({
                    currentPlayerIndex: (context.currentPlayerIndex ?? 0) + 1,
                })),
                after: {
                7000: [ 
                    {
                        target: "#EndGame",
                        guard: ({ context }) =>
                        (context.currentPlayerIndex ?? 0) >=
                        (context.players?.length ?? 0),
                    },
                    { target: "#NextPlayerReady" }
                    ]
                }
                },
           }
        },
        Hist: 
        {
        type: "history",
        history: "shallow",
        },
    }
        },

        EndGame: {
        id: "EndGame",
        type: "final",
        data: (context: DMContext) => ({
            players: context.players,
        })
        },

        NoInput: 
          {
            id: "NoInput",
            entry: {
            type: "azure.speakSSML",
                params: { ssml: `
                    ${ssmlStrings.start}
                    I can't hear you
                    ${ssmlStrings.end}`,},
            },
            after: {
                    3000:   // 3 second pause
                    {
                        target: "#MiniGame.Hist"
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
        on: 
            { 
            SPEAK_COMPLETE: {target: "#StartGame.Ask",},
            }
        },
}
})
