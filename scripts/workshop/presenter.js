const get = (id) => document.getElementById(id);
const cards = [...document.querySelectorAll("section")];
const picker = get("case"),
  show = get("show"),
  clock = document.querySelector("output"),
  play = get("play");
let position = 0,
  remaining = 120000,
  end = 0,
  interval;
function draw() {
  const sec = Math.ceil(remaining / 1000);
  clock.value = sec
    ? String(Math.floor(sec / 60)).padStart(2, "0") + ":" + String(sec % 60).padStart(2, "0")
    : labels.finished;
}
function pause() {
  if (interval) remaining = Math.max(0, end - Date.now());
  clearInterval(interval);
  interval = undefined;
  play.textContent = labels.start;
  draw();
}
function reset() {
  pause();
  remaining = 120000;
  draw();
}
get("reset").onclick = reset;
play.onclick = () => {
  if (interval) {
    pause();
    return;
  }
  if (remaining <= 0) reset();
  end = Date.now() + remaining;
  play.textContent = labels.pause;
  interval = setInterval(() => {
    remaining = Math.max(0, end - Date.now());
    if (!remaining) pause();
    else draw();
  }, 200);
};
function reveal(on) {
  const feedback = cards[position].querySelector(".reason");
  feedback.hidden = !on;
  show.textContent = on ? labels.hide : labels.reveal;
  show.setAttribute("aria-expanded", String(on));
  if (on) {
    pause();
    feedback.scrollIntoView({ block: "center" });
  }
}
show.onclick = () => reveal(show.getAttribute("aria-expanded") !== "true");
function go(index) {
  if (index < 0 || index >= cards.length) return;
  reveal(false);
  reset();
  cards[position].hidden = true;
  position = index;
  picker.selectedIndex = index;
  cards[index].hidden = false;
  get("prev").disabled = !index;
  get("next").disabled = index === cards.length - 1;
  cards[index].querySelector("h1").focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
get("prev").onclick = () => go(position - 1);
get("next").onclick = () => go(position + 1);
picker.onchange = () => go(picker.selectedIndex);
document.addEventListener("keydown", (event) => {
  if (event.target === picker || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey)
    return;
  if (event.key === "ArrowRight") go(position + 1);
  if (event.key === "ArrowLeft") go(position - 1);
  if (event.key === "Escape") reveal(false);
});

get("print").onclick = () => window.print();
const initial = cards.findIndex((card) => location.hash === "#lab=" + card.id);
if (initial > 0) go(initial);
if (location.protocol === "file:") get("save").hidden = true;
