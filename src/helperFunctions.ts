import type { NLUObject, Player, Question, MiniGame } from "./types";

export function createPlayers(input: number | NLUObject | null): Player[] {
  let count = 0;

  if (typeof input === "number") {
    count = input; 
  } else if (input && input.entities) {
    const entity = input.entities.find(e => e.category === "number_of_players");
    if (entity) {
      const text = entity.text.trim().toLowerCase();

      switch (text) {
        case "one": count = 1; break;
        case "two": count = 2; break;
        case "three": count = 3; break;
        case "four": count = 4; break;
        case "five": count = 5; break;
        default: 

          count = parseInt(text) || 0;
      }
    }
  }

  return Array.from({ length: count }, (_, i) => ({
    id: `player${i + 1}`,
    name: "",
    score: 0,
    time: 60000
  }));
}

export function getName(nluValue: NLUObject) 
{
  return nluValue.entities.find(e => e.category === "Name")?.text;
}


export function getYesNo(nluValue: NLUObject) : boolean | undefined 
{
  if(nluValue.entities.some(e => e.category === "yes") && nluValue.entities.some(e => e.category === "no")) 
    {return undefined;} 

  if(nluValue.entities.some(e => e.category === "yes")) 
    {return true;}

  if(nluValue.entities.some(e => e.category === "no")) 
    {return false;}

  return undefined;
}


export function getRandomQuestion(questions: Question[] = []): Question | undefined {
  if (questions.length === 0) return undefined;
  return questions[Math.floor(Math.random() * questions.length)];
}

export function isAnswerCorrect(
  yesNo: Boolean | undefined,
  question?: Question
): boolean {
  if (!question || question.correctAnswer.length === 0) return false;
  const correctAnswer = question.correctAnswer[0]; 
  const playerAnswer = yesNo === true ? "yes" : yesNo === false ? "no" : undefined;
  if (!playerAnswer) return false;
  return playerAnswer === correctAnswer;
}

export function getScoreUpdate(
  players: Player[],
  currentPlayerIndex: number,
  yesNo: boolean | undefined,
  question?: Question
): Player[] {
  const playerGotItRight = isAnswerCorrect(yesNo, question);

  return players.map((p, i) =>
    i === currentPlayerIndex
      ? { ...p, score: p.score + (playerGotItRight ? 3 : 0) }
      : p
  );
}

export function getFeedbackSSML(
  player: Player,
  question: Question,
  yesNo: Boolean
): string {
  const correct = isAnswerCorrect(yesNo, question);
  const playerAnswer = yesNo ? "yes" : "no";

 if (correct) {
    return `Correct, ${player.name}! You answered "${playerAnswer} and in fact ${question.funfact}`;
  } else {
    return `Oops, ${player.name}! You answered "${playerAnswer}", correct was "${question.correctAnswer[0]}, because ${question.funfact}".`;
  }
}


export function renderPlayerTimes(players: any[], currentIndex: number, turnStartTime: number | undefined) {
  const container = document.querySelector("#playerTimes");
  if (!container) return;

  const now = Date.now();

  container.innerHTML = players.map((p, i) => {
    let timeLeft = p.time ?? 0;

    if (i === currentIndex && turnStartTime) {
      timeLeft -= (now - turnStartTime);
    }

    const seconds = Math.max(0, Math.floor(timeLeft / 1000));

    return `
      <div class="${i === currentIndex ? 'active-player' : ''}">
        ${p.name}: ${seconds}s
      </div>
    `;
  }).join("");
}

export function renderBears(currentIndex: number, currentMiniGame: MiniGame) {
  const container = document.getElementById("bearContainer");
  if (!container) return;

  container.innerHTML = "";

  currentMiniGame.imgs?.forEach((img, index) => {
    const div = document.createElement("div");
    div.classList.add("bear-card");

    if (index === currentIndex) div.classList.add("active");

    const image = document.createElement("img");
    image.src = img.imgString ?? "";
    image.alt = img.imgName ?? "";
    div.appendChild(image);

    const label = document.createElement("div");
    label.textContent = img.imgName ?? "";
    div.appendChild(label);
    container.appendChild(div);
  });
}

export function isBearAnswerCorrect(
  lastWord: string | undefined,
  currentMiniGame: MiniGame,
  currentImg: number
) {
  if (!lastWord || !currentMiniGame?.imgs) return false;

  const requiredLetters =
    currentMiniGame.imgs[currentImg]?.imgCorrectAnswer?.map(a => a.toLowerCase()) ?? [];

  // Splitting name (hyphen or space)
  const nameParts = lastWord
    .toLowerCase()
    .split(/[\s-]+/)  
    .filter(Boolean); 

  // Checking if number of parts matches number of required letters
  if (nameParts.length !== requiredLetters.length) return false;

  // Checking if initial letter of each name partmatches correct letter
  return requiredLetters.every((letter, index) => nameParts[index][0] === letter);
}

export const ssmlStrings = {
  start: `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xmlns:mstts="http://www.w3.org/2001/mstts" xmlns:emo="http://www.w3.org/2009/10/emotionml" xml:lang="en-US"> <voice name="en-US-GuyNeural">`,
  end: `</voice></speak>`,
  styleStart: `<mstts:express-as style="cheerful">`,
  styleEnd: `</mstts:express-as>`
}

export const backgroundAudio = new Audio("/audio/partytuneTeddy.mp3");
backgroundAudio.loop = true;
backgroundAudio.volume = 0.15;

export function fadeAudio(audio: HTMLAudioElement, targetVolume: number, duration: number) {
  let currentStep = 0;
  const fadeInterval = setInterval(() => {
    currentStep++;
    audio.volume = Math.min(Math.max(audio.volume + ((targetVolume - audio.volume) / (duration / 50)), 0), 1);
    if (currentStep >= (duration / 50)) {
      clearInterval(fadeInterval);
      audio.volume = targetVolume;
    }
  }, 50);
}