"use strict";

const chapters = new Map([
  [0, ["全部", "全部考点"]],
  [1, ["第一章", "绪论"]],
  [2, ["第二章", "燃烧与大气污染"]],
  [3, ["第三章", "除尘"]],
  [4, ["第四章", "气态污染物控制基础"]],
  [5, ["第五章", "硫氧化物控制"]],
  [6, ["第六章", "NOₓ 控制"]],
  [7, ["第七至九章", "VOCs、机动车尾气与异味"]]
]);
const priorityLabels = { red: "红字重点", bold: "加粗重点", normal: "常规复习" };
const reviews = window.AIR_REVIEW;
const search = document.getElementById("search");
const sectionList = document.getElementById("reviews");
const chapterSelect = document.getElementById("chapter-select");
const status = document.getElementById("status");
const empty = document.getElementById("empty");
const expand = document.getElementById("expand");
const quizButton = document.getElementById("quiz-mode");
const imageDialog = document.getElementById("image-dialog");
const dialogImage = document.getElementById("dialog-image");
const state = { chapter: 0, level: "all", quiz: false };
const sections = new Map();
const chapterButtons = new Map();
const priorityButtons = [...document.querySelectorAll("#priority button")];
const searchAliases = new Map([
  ["斯托克斯", "stokes 斯托克斯 斯托克斯直径 司托克斯"],
  ["空气动力", "空气动力学 质量中值 空气动力学当量直径"],
  ["德意希", "deutsch 德意希 德奇"],
  ["旋风", "旋风 旋风除尘器 旋风分离器"],
  ["布袋", "布袋 袋式除尘 袋滤"],
  ["文丘里", "文丘里 venturi 文氏"],
  ["最小液", "最小液气比 最小液体流量 Lmin"],
  ["湿式电", "湿电 wesp"],
  ["石灰石", "石灰石 石膏 石灰石-石膏"],
  ["选择性催化还原", "scr 选择性催化还原"],
  ["选择性非催化还原", "sncr 选择性非催化还原"]
]);

function node(tag, className, content) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content) element.textContent = content;
  return element;
}

function normalized(value) {
  const subscripts = { "₀":"0", "₁":"1", "₂":"2", "₃":"3", "₄":"4", "₅":"5", "₆":"6", "₇":"7", "₈":"8", "₉":"9", "ₓ":"x", "ₐ":"a" };
  return value.toLowerCase().normalize("NFKC")
    .replace(/[₀₁₂₃₄₅₆₇₈₉ₓₐ]/g, (symbol) => subscripts[symbol])
    .replace(/[−–—‑]/g, "-")
    .replace(/[“”‘’·]/g, "");
}

function searchable(item) {
  const raw = [
    item.title, item.lead, item.group || "", item.priorityNote || "", ...item.source,
    ...item.blocks.flatMap((block) => [block.label, block.text, block.formula, block.caption]),
    item.check.question, item.check.answer
  ].filter(Boolean).join(" ");
  const aliases = [...searchAliases].filter(([term]) => raw.includes(term)).map(([, terms]) => terms);
  return normalized([raw, ...aliases].join(" "));
}

function imageBlock(block) {
  const figure = node("figure", "review-figure");
  const button = node("button", "figure-button");
  const caption = block.caption || block.label;
  button.type = "button";
  button.setAttribute("aria-label", "放大查看 " + caption);
  const img = node("img");
  img.src = block.image;
  img.alt = caption;
  img.loading = "lazy";
  img.decoding = "async";
  button.append(img);
  button.addEventListener("click", () => {
    document.getElementById("image-title").textContent = caption;
    dialogImage.src = block.image;
    dialogImage.alt = caption;
    imageDialog.showModal();
  });
  figure.append(button, node("figcaption", "", caption));
  return figure;
}

function materialBlock(block) {
  if (block.image) return imageBlock(block);
  const section = node("div", "study-block");
  if (block.label) section.append(node("strong", "block-label", block.label));
  if (block.text) section.append(node("p", "", block.text));
  if (block.formula) section.append(node("div", "formula", block.formula));
  return section;
}

function reviewEntry(item) {
  const details = node("details", "review");
  details.id = item.id;
  details.dataset.priority = item.priority;
  const summary = node("summary");
  summary.append(
    node("span", "badge " + item.priority, item.alsoBold ? "红字加粗" : priorityLabels[item.priority]),
    node("strong", "review-title", item.title),
    node("span", "review-lead", item.lead)
  );
  const body = node("div", "review-body");
  const material = node("div", "study-material");
  if (item.priorityNote) material.append(node("p", "priority-note", item.priorityNote));
  if (item.gapNote) material.append(node("p", "gap-note", item.gapNote));
  material.append(...item.blocks.map(materialBlock));
  const reference = node("div", "reference");
  const sourceList = node("ul");
  for (const source of item.source) sourceList.append(node("li", "", source));
  reference.append(node("strong", "", "教材与课件"), sourceList);
  const quiz = node("div", "quiz");
  const answer = node("details", "answer");
  answer.append(node("summary", "", "查看答案"), node("p", "answer-text", item.check.answer));
  quiz.append(node("p", "quiz-question", item.check.question), answer);
  body.append(material, reference, quiz);
  details.append(summary, body);
  details.addEventListener("toggle", updateExpand);
  return { item, details, searchable: searchable(item) };
}

function nameFor(chapter) {
  const [number, title] = chapters.get(chapter);
  return chapter === 0 ? title : number + "　" + title;
}

function installNavigation() {
  const nav = document.getElementById("chapter-nav");
  for (const [chapter] of chapters) {
    const label = nameFor(chapter);
    const count = chapter === 0 ? reviews.length : reviews.filter((entry) => entry.chapter === chapter).length;
    const option = node("option", "", label);
    option.value = String(chapter);
    chapterSelect.append(option);
    const button = node("button", "chapter-button");
    button.type = "button";
    const counter = node("span", "", String(count));
    counter.setAttribute("aria-label", count + " 个考点");
    button.append(node("span", "", label), counter);
    button.addEventListener("click", () => selectChapter(chapter));
    nav.append(button);
    chapterButtons.set(chapter, button);
  }
}

function installReviews() {
  for (const [chapter] of chapters) {
    if (chapter === 0) continue;
    const section = node("section", "review-chapter");
    const heading = node("h3", "", nameFor(chapter));
    heading.id = "chapter-" + chapter;
    section.setAttribute("aria-labelledby", heading.id);
    section.append(heading);
    sectionList.append(section);
    sections.set(chapter, { section, heading, groups: new Map() });
  }
  return reviews.map((item) => {
    const section = sections.get(item.chapter);
    const groupName = item.group || "";
    if (!section.groups.has(groupName)) {
      const group = node("div", "review-group");
      if (groupName) group.append(node("h4", "", groupName));
      section.groups.set(groupName, group);
      section.section.append(group);
    }
    const entry = reviewEntry(item);
    section.groups.get(groupName).append(entry.details);
    return entry;
  });
}

function selectChapter(chapter) {
  state.chapter = chapter;
  refresh();
}

function updateExpand() {
  const visible = entries.filter(({ details }) => !details.hidden);
  expand.disabled = visible.length === 0;
  expand.textContent = visible.length && visible.every(({ details }) => details.open) ? "收起本页" : "展开本页";
}

function refresh() {
  const terms = normalized(search.value).trim().split(/\s+/).filter(Boolean);
  let count = 0;
  for (const { item, details, searchable: text } of entries) {
    const matchesChapter = state.chapter === 0 || state.chapter === item.chapter;
    const matchesPriority = state.level === "all" || state.level === item.priority || (state.level === "bold" && item.alsoBold);
    details.hidden = !(matchesChapter && matchesPriority && terms.every((term) => text.includes(term)));
    if (!details.hidden) {
      count++;
      if (state.quiz) details.open = true;
    }
  }
  for (const [chapter, { section, heading, groups }] of sections) {
    for (const group of groups.values()) group.hidden = !group.querySelector(".review:not([hidden])");
    section.hidden = !section.querySelector(".review:not([hidden])");
    heading.hidden = state.chapter === chapter;
  }
  for (const [chapter, button] of chapterButtons) {
    if (state.chapter === chapter) button.setAttribute("aria-current", "true");
    else button.removeAttribute("aria-current");
  }
  chapterSelect.value = String(state.chapter);
  document.getElementById("view-title").textContent = nameFor(state.chapter);
  priorityButtons.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.level === state.level)));
  status.textContent = "显示 " + count + " 个考点，共 " + reviews.length + " 个";
  empty.hidden = count > 0;
  updateExpand();
}

function openFragment() {
  const hash = location.hash.slice(1);
  const entry = entries.find(({ item }) => item.id === hash);
  if (!entry) return;
  state.chapter = entry.item.chapter;
  state.level = "all";
  search.value = "";
  refresh();
  entry.details.open = true;
  entry.details.scrollIntoView({ block: "start" });
  entry.details.querySelector("summary").focus({ preventScroll: true });
}

installNavigation();
const entries = installReviews();
search.addEventListener("input", refresh);
chapterSelect.addEventListener("change", () => selectChapter(Number(chapterSelect.value)));
for (const button of priorityButtons) {
  button.addEventListener("click", () => {
    state.level = button.dataset.level;
    refresh();
  });
}
expand.addEventListener("click", () => {
  const visible = entries.filter(({ details }) => !details.hidden);
  const open = !visible.every(({ details }) => details.open);
  visible.forEach(({ details }) => { details.open = open; });
  updateExpand();
});
quizButton.addEventListener("click", () => {
  state.quiz = !state.quiz;
  quizButton.setAttribute("aria-pressed", String(state.quiz));
  document.getElementById("study").classList.toggle("is-quiz-mode", state.quiz);
  if (state.quiz) {
    for (const answer of sectionList.querySelectorAll(".answer[open]")) answer.open = false;
  }
  refresh();
});
imageDialog.addEventListener("close", () => dialogImage.removeAttribute("src"));
imageDialog.addEventListener("click", (event) => {
  if (event.target === imageDialog) {
    const rect = imageDialog.getBoundingClientRect();
    const outside = event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
    if (outside) imageDialog.close();
  }
});
window.addEventListener("hashchange", openFragment);
refresh();
openFragment();
