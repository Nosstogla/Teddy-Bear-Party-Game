import "./style.css";
import { setupButton } from "./dm/menu.ts";

document.querySelector<HTMLDivElement>("#app")!.innerHTML = `
  <div>
    <div id="xLetterGameUI">
      <div id="playerTimesContainer">
        <h2>Player Turn</h2>
        <div id="playerTimes"></div>
      </div>
    </div>

  <div id="bearGameUI">
    <div id="bearContainer"></div>
  </div>
    
  <div class="card">
      <button id="counter" type="button"></button>
  </div>
</div>
`;

setupButton(document.querySelector<HTMLButtonElement>("#counter")!);