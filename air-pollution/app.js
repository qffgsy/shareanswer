(() => {
  'use strict';

  const types = new Map([
    ['all', '全部'],
    ['choice', '选择题'],
    ['cloze', '填空题'],
    ['term', '名词解释'],
    ['short', '简答题'],
    ['essay', '论述题'],
    ['calculation', '计算题']
  ]);
  const priorities = { red: '红字重点', bold: '加粗重点' };
  const labels = 'ABCDEFGH';
  const training = document.getElementById('training');
  const search = document.getElementById('question-search');
  const chapterFilter = document.getElementById('chapter-filter');
  const originFilter = document.getElementById('origin-filter');
  const focusFilter = document.getElementById('focus-filter');
  const noResults = document.getElementById('no-results');
  const result = document.getElementById('questions');
  const typeNav = document.getElementById('type-nav');
  const status = document.getElementById('search-status');
  const loadStatus = document.getElementById('load-status');
  const legacyRoot = document.getElementById('legacy-exercises');
  const calculationMap = document.getElementById('calculation-map');

  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  }

  function disclosure(title, className) {
    const panel = node('details', className);
    panel.append(node('summary', '', title));
    return panel;
  }

  function normalized(text) {
    return text.normalize('NFKC').toLowerCase()
      .replace(/[ₓ−–—]/g, (symbol) => symbol === 'ₓ' ? 'x' : '-');
  }

  function blankKey(text) {
    return normalized(text).replace(/[\s，,。;；、：:()（）]/g, '');
  }

  function answerSet(question, panel) {
    if (question.source.length === 0) return;
    const note = node('div', 'question-source');
    note.append(node('strong', '', '教材与课件来源'));
    const list = node('ul');
    for (const source of question.source) list.append(node('li', '', source));
    note.append(list);
    panel.append(note);
  }

  function interactiveForm(question) {
    const form = node('form', 'practice-form');
    const isChoice = question.type === 'choice';
    const fieldset = node('fieldset');
    const legend = isChoice
      ? (question.correct.length === 1 ? '选择一项' : '选择所有正确项')
      : '按题干顺序填写';
    fieldset.append(node('legend', '', legend));
    const fields = [];
    const entries = isChoice ? question.choices : question.blanks;
    entries.forEach((entry, index) => {
      const label = node('label', isChoice ? 'choice-option' : 'fill-option');
      const field = node('input');
      field.name = question.id;
      fields.push(field);
      if (isChoice) {
        field.type = question.correct.length === 1 ? 'radio' : 'checkbox';
        label.append(field, node('span', '', labels[index] + '　' + entry));
      } else {
        field.type = 'text';
        field.autocomplete = 'off';
        label.append(node('span', '', '第 ' + (index + 1) + ' 空'), field);
      }
      fieldset.append(label);
    });
    const submit = node('button', 'check-answer', '检查答案');
    submit.type = 'submit';
    const feedback = node('p', 'feedback');
    feedback.setAttribute('role', 'status');
    form.append(fieldset, submit, feedback);
    form.addEventListener('input', () => {
      feedback.textContent = '';
      delete feedback.dataset.result;
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (isChoice) {
        const selected = [];
        fields.forEach((field, index) => {
          if (field.checked) selected.push(index);
        });
        if (selected.length === 0) {
          feedback.textContent = '请先选择。';
          return;
        }
        const correct = selected.length === question.correct.length &&
          question.correct.every((index) => selected.includes(index));
        feedback.textContent = correct ? '回答正确。' : '选项尚未全部答对。可以再试或查看解析。';
        feedback.dataset.result = correct ? 'correct' : 'review';
        return;
      }
      const values = fields.map((field) => blankKey(field.value));
      const results = values.map((value, index) => question.blanks[index].some((answer) => blankKey(answer) === value));
      feedback.textContent = results.map((correct, index) => {
        const state = !values[index] ? '待填写' : correct ? '正确' : '待核对';
        return '第 ' + (index + 1) + ' 空' + state;
      }).join('，') + '。';
      feedback.dataset.result = results.every(Boolean) ? 'correct' : 'review';
    });
    return form;
  }

  function questionCard(question, chapter) {
    const element = disclosure('', 'question');
    element.id = question.id;
    const heading = element.querySelector('summary');
    const kind = question.type === 'choice' && question.correct.length > 1 ? '多选题' : types.get(question.type);
    heading.append(node('span', 'question-type', kind), node('strong', '', question.title));
    const meta = node('span', 'question-meta');
    meta.append(node('span', '', question.number || chapter.label));
    if (priorities[question.priority]) meta.append(node('span', 'priority ' + question.priority, priorities[question.priority]));
    heading.append(meta);

    const body = node('div', 'training-body');
    const oldContent = question.origin === 'legacy' ?
      document.getElementById(question.id).querySelector('.q-content').cloneNode(true) : null;
    const oldPrompt = oldContent?.querySelector('.prompt');
    body.append(oldPrompt || node('p', 'prompt', question.prompt));
    if (question.type === 'choice' || question.type === 'cloze') body.append(interactiveForm(question));
    if (question.guide?.length) {
      const guide = disclosure('查看解题提示', 'inner-panel');
      const steps = node('ol');
      for (const step of question.guide) steps.append(node('li', '', step));
      guide.append(steps);
      body.append(guide);
    }
    const answer = disclosure('查看答案与解析', 'inner-panel answer');
    if (question.type === 'choice') {
      answer.append(node('p', 'correct-options', '正确选项 ' + question.correct.map((index) => labels[index]).join('、')));
    }
    answer.append(oldContent || node('p', 'answer-text', question.answer));
    if (question.variants) {
      const variants = node('div', 'variants');
      variants.append(node('strong', '', '常见变式'), node('p', '', question.variants));
      answer.append(variants);
    }
    body.append(answer);
    answerSet(question, body);
    element.append(body);
    return {
      question,
      element,
      answer,
      searchText: normalized([
        question.number, chapter.label, question.title, question.prompt, question.answer,
        question.variants, oldContent?.textContent, ...question.source, ...(question.choices || [])
      ].filter(Boolean).join(' '))
    };
  }

  function renderBookMap(chapters, entries) {
    const content = document.getElementById('book-map-content');
    const existing = entries.filter(({ question }) => question.origin === 'legacy');
    const counts = [...types].filter(([id]) => id !== 'all').map(([id, title]) => {
      const count = existing.filter(({ question }) => question.type === id).length;
      return count ? (title + ' ' + count + ' 道') : '';
    }).filter(Boolean);
    content.append(node('p', '', '已做教材课后题 ' + existing.length + ' 道，包括' + counts.join('、') + '。脱硝技术对比和锅炉方案两道题用于论述训练。'));
    const list = node('div', 'book-sections');
    for (const chapter of chapters) {
      const section = node('section', 'book-section');
      const old = existing.filter(({ question }) => question.chapter === chapter.id);
      section.append(node('h3', '', chapter.label), node('p', 'book-scope', chapter.scope), node('p', '', chapter.focus));
      if (old.length) {
        const references = node('ul', 'book-references');
        for (const { question } of old) {
          const row = node('li');
          const link = node('a', '', question.number + '　' + question.title);
          link.href = '#' + question.id;
          row.append(link);
          references.append(row);
        }
        section.append(references);
      } else {
        section.append(node('p', 'book-scope', '本次补入该部分的训练题。'));
      }
      list.append(section);
    }
    content.append(list);
  }

  function renderCalculationMap(routes) {
    const content = document.getElementById('calculation-map-content');
    content.append(node('p', '', '这些设问根据老师划的重点、教材公式和课后习题整理。展开题型后先尝试列式，再对照解题路线。'));
    for (const route of routes) {
      const panel = disclosure(route.title, 'calculation-route');
      panel.append(
        node('p', 'route-question', route.question),
        node('p', '', route.plan),
        node('p', 'book-scope', route.source)
      );
      content.append(panel);
    }
  }

  function showLegacyFallback() {
    loadStatus.textContent = '专项题库暂时无法加载。下方仍可查阅教材课后题及原解析。';
    const openQuestion = () => {
      const legacy = document.getElementById(location.hash.slice(1));
      if (!legacy?.classList.contains('question')) return;
      legacy.open = true;
      legacy.scrollIntoView({ block: 'start' });
    };
    window.addEventListener('hashchange', openQuestion);
    openQuestion();
  }

  function addChapterOption(value, label) {
    const option = node('option', '', label);
    option.value = String(value);
    chapterFilter.append(option);
  }

  function start(bank) {
    const chapters = new Map(bank.chapters.map((chapter) => [chapter.id, chapter]));
    addChapterOption('all', '全部教材范围');
    for (const chapter of bank.chapters) addChapterOption(chapter.id, chapter.label);

    const records = bank.questions.map((question) => questionCard(question, chapters.get(question.chapter)));
    const recordById = new Map(records.map((entry) => [entry.question.id, entry]));
    const groups = new Map();
    const buttons = new Map();
    let activeType = 'all';
    for (const [id, title] of types) {
      const button = node('button', 'type-button');
      button.type = 'button';
      button.append(node('span', '', title), node('span', 'type-count', String(
        id === 'all' ? records.length : records.filter(({ question }) => question.type === id).length
      )));
      button.addEventListener('click', () => {
        activeType = id;
        if (id === 'calculation') calculationMap.open = true;
        refresh();
      });
      typeNav.append(button);
      buttons.set(id, button);
      if (id === 'all') continue;
      const group = node('section', 'type-section');
      const titleElement = node('h3', '', title);
      titleElement.id = 'type-' + id;
      group.setAttribute('aria-labelledby', titleElement.id);
      group.append(titleElement);
      groups.set(id, group);
      result.append(group);
    }
    for (const entry of records) groups.get(entry.question.type).append(entry.element);

    renderBookMap(bank.chapters, records);
    renderCalculationMap(bank.calculationRoutes);
    legacyRoot.remove();
    loadStatus.hidden = true;
    training.hidden = false;

    function refresh() {
      const terms = normalized(search.value).trim().split(/\s+/).filter(Boolean);
      let count = 0;
      for (const { question, element, searchText } of records) {
        element.hidden = (activeType !== 'all' && question.type !== activeType)
          || (chapterFilter.value !== 'all' && String(question.chapter) !== chapterFilter.value)
          || (originFilter.value !== 'all' && question.origin !== originFilter.value)
          || (focusFilter.checked && !priorities[question.priority])
          || !terms.every((term) => searchText.includes(term));
        if (!element.hidden) count += 1;
      }
      for (const [id, group] of groups) {
        group.hidden = !group.querySelector('.question:not([hidden])');
        group.querySelector('h3').hidden = activeType === id;
      }
      for (const [id, button] of buttons) button.setAttribute('aria-pressed', String(id === activeType));
      document.getElementById('training-title').textContent = activeType === 'all' ? '练习题' : types.get(activeType) + '训练';
      status.textContent = '显示 ' + count + ' 道，共 ' + records.length + ' 道';
      noResults.hidden = count > 0;
    }

    function openLinkedQuestion() {
      const entry = recordById.get(location.hash.slice(1));
      if (!entry) return;
      activeType = entry.question.type;
      search.value = '';
      chapterFilter.value = 'all';
      originFilter.value = 'all';
      focusFilter.checked = false;
      refresh();
      entry.element.open = true;
      if (entry.question.origin === 'legacy') entry.answer.open = true;
      entry.element.scrollIntoView({ block: 'start' });
      entry.element.querySelector('summary').focus({ preventScroll: true });
    }

    search.addEventListener('input', refresh);
    for (const filter of [chapterFilter, originFilter, focusFilter]) filter.addEventListener('change', refresh);
    window.addEventListener('hashchange', openLinkedQuestion);
    refresh();
    openLinkedQuestion();
    window.MathJax?.startup?.promise.then(() => window.MathJax.typesetPromise([result])).catch(console.error);
  }

  fetch('training-bank.json')
    .then((response) => {
      if (!response.ok) throw new Error('Training bank request failed: ' + response.status);
      return response.json();
    })
    .then(start)
    .catch(showLegacyFallback);
})();
