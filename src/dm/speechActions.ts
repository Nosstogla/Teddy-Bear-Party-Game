import type { DMContext } from "../types";

export const speechActions = {
      
        "spst.speak": ({ context }: {context: DMContext}, params: { utterance: string }) => context.spstRef.send
          (
            {
              type: "SPEAK",
              value: 
                {
                  utterance: params.utterance,
                },
            }
          ),

        "spst.listen": ({ context }: {context: DMContext}) => context.spstRef.send
          (
            {
              type: "LISTEN",
              value: { nlu: true } /** Local activation of NLU */,
            }
          ),

      
      };