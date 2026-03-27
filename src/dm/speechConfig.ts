import { KEY, NLU_KEY } from "../keys.ts";
import type { Settings } from "speechstate";

export const azureLanguageCredentials = {
endpoint: "https://lang-99.cognitiveservices.azure.com/language/:analyze-conversations?api-version=2024-11-15-preview" /** your Azure CLU prediction URL */,
key: NLU_KEY /** reference to your Azure CLU key */,
deploymentName: "game" /** your Azure CLU deployment */,
projectName: "game" /** your Azure CLU project name */,
};

// export const azureCredentials = {
//   endpoint: "https://switzerlandnorth.api.cognitive.microsoft.com/sts/v1.0/issuetoken",
//   key: KEY,
// };

// export const settings: Settings = {
//   azureLanguageCredentials: azureLanguageCredentials, /** global activation of NLU */
//   azureCredentials: azureCredentials,
//   azureRegion: "switzerlandnorth",
//   asrDefaultCompleteTimeout: 0,
//   asrDefaultNoInputTimeout: 30000,
//   locale: "en-US",
//   ttsDefaultVoice: "en-US-DavisNeural",
// };

export const azureCredentials = {
  endpoint:"https://norwayeast.api.cognitive.microsoft.com/sts/v1.0/issuetoken",
  key: KEY,
};

export const settings: Settings = {
  azureLanguageCredentials: azureLanguageCredentials,
  azureCredentials: azureCredentials,
  azureRegion: "norwayeast",
  asrDefaultCompleteTimeout: 0,
  asrDefaultNoInputTimeout: 30000,
  locale: "en-US",
  ttsDefaultVoice: "en-US-DavisNeural",
};
