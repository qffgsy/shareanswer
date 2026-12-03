document.querySelectorAll("[data-figure-group]").forEach((group) => {
  const filter = group.querySelector("select");
  const status = group.querySelector("[role='status']");
  const items = [...group.querySelectorAll("figure[data-tags]")];
  const showMatchingFigures = () => {
    const selected = filter.value;
    let shown = 0;
    for (const item of items) {
      item.hidden = selected !== "all" && !item.dataset.tags.split(" ").includes(selected);
      if (!item.hidden) shown += 1;
    }
    status.textContent = `显示 ${shown} / ${items.length} 幅图`;
  };
  filter.closest(".study-filter").hidden = false;
  filter.addEventListener("change", showMatchingFigures);
  showMatchingFigures();
});