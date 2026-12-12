/* ============================================
   STYLISHANDHEALTHY — QUICK ANSWER SEARCH
   ============================================ */

'use strict';

(function initQuickAnswers() {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const entries = Array.isArray(window.SH_QUICK_ANSWERS) ? window.SH_QUICK_ANSWERS : [];
  const form = document.getElementById('answerForm');
  const input = document.getElementById('answerSearch');
  const result = document.getElementById('answerResult');
  const panel = document.getElementById('answerPanel');
  const suggestions = document.getElementById('answerSuggestions');
  const promptButtons = document.querySelectorAll('[data-question]');

  if (!form || !input || !result || !panel || !suggestions) return;

  const stopWords = new Set([
    'a', 'about', 'actually', 'am', 'an', 'and', 'any', 'are', 'at', 'be', 'been', 'can', 'could', 'did', 'do',
    'does', 'doing', 'for', 'from', 'get', 'got', 'has', 'have', 'how', 'i', 'im', 'if', 'in', 'is', 'it', 'its',
    'just', 'me', 'my', 'of', 'on', 'or', 'really', 'should', 'so', 'tell', 'that', 'the', 'there',
    'this', 'to', 'very', 'was', 'what', 'whats', 'when', 'where', 'which', 'who', 'why', 'will', 'with',
    'would', 'you', 'your', 'ur', 'u', 'please', 'pls', 'know', 'want', 'need', 'thing', 'things'
  ]);

  const spellingAliases = new Map([
    ['salycilic', 'salicylic'],
    ['salycilkic', 'salicylic'],
    ['salicilic', 'salicylic'],
    ['saliclyic', 'salicylic'],
    ['benzyol', 'benzoyl'],
    ['moisterizer', 'moisturizer'],
    ['moisturiser', 'moisturizer'],
    ['moisturisers', 'moisturizers'],
    ['sun screen', 'sunscreen'],
    ['sun cream', 'sunscreen'],
    ['sun block', 'sunscreen'],
    ['face wash', 'cleanser'],
    ['face mask', 'mask'],
    ['hair loss', 'hairloss shedding'],
    ['losing hair', 'hairloss shedding'],
    ['dark spots', 'darkspot hyperpigmentation'],
    ['dark spot', 'darkspot hyperpigmentation'],
    ['dark marks', 'darkspot hyperpigmentation'],
    ['fine lines', 'wrinkles'],
    ['red light', 'redlight led'],
    ['vit c', 'vitamin c'],
    ['colour', 'color']
  ]);

  // Words that mean the same thing to a reader. Matching a synonym counts nearly as much as the word itself.
  const synonymGroups = [
    ['acne', 'pimple', 'zit', 'breakout', 'blemish', 'spot', 'comedone', 'whitehead'],
    ['sunscreen', 'spf', 'sunblock', 'suncream', 'uv'],
    ['moisturizer', 'cream', 'lotion', 'hydrator', 'moisturize', 'moisturizing'],
    ['wrinkle', 'aging', 'ageing', 'antiaging', 'crepey', 'sagging', 'firmness'],
    ['hyperpigmentation', 'pigmentation', 'melasma', 'pih', 'discoloration', 'darkspot', 'mark'],
    ['retinol', 'retinoid', 'tretinoin', 'adapalene', 'differin', 'retinal'],
    ['irritation', 'sting', 'stinging', 'burn', 'burning', 'tingle', 'tingling', 'itchy', 'itch'],
    ['exfoliate', 'exfoliant', 'exfoliation', 'exfoliating', 'peel', 'aha', 'bha'],
    ['oily', 'greasy', 'shiny', 'sebum', 'oil'],
    ['dry', 'dehydrated', 'flaky', 'tight', 'dryness'],
    ['hairloss', 'shedding', 'thinning', 'balding', 'alopecia', 'bald'],
    ['dandruff', 'flake', 'seborrheic'],
    ['ozempic', 'wegovy', 'semaglutide', 'mounjaro', 'zepbound', 'tirzepatide', 'glp'],
    ['scar', 'scarring', 'pitted', 'icepick'],
    ['pregnant', 'pregnancy', 'breastfeeding', 'nursing'],
    ['cleanser', 'wash', 'cleansing'],
    ['niacinamide', 'nicotinamide', 'b3'],
    ['vitamin', 'ascorbic'],
    ['work', 'effective', 'legit', 'worth', 'scam', 'hype', 'help', 'proven'],
    ['safe', 'safety', 'harmful', 'dangerous', 'toxic', 'risk', 'risky'],
    ['teen', 'teenager', 'kid', 'child'],
    ['redness', 'flushing', 'red'],
    ['pore', 'blackhead'],
    ['tan', 'tanning', 'sunburn', 'burnt'],
    ['led', 'redlight', 'light'],
    ['glute', 'butt', 'booty'],
    ['weight', 'fat', 'calorie'],
    ['microneedling', 'needle', 'needling', 'dermaroller'],
    ['tallow', 'beef'],
    ['fragrance', 'perfume', 'scent', 'scented']
  ];

  const stem = token => {
    if (token.length <= 3 || /\d/.test(token)) return token;
    if (token.endsWith('ies') && token.length > 4) return `${token.slice(0, -3)}y`;
    if (/(ches|shes|sses|xes)$/.test(token)) return token.slice(0, -2);
    if (token.endsWith('s') && !/(ss|us|is|os)$/.test(token)) return token.slice(0, -1);
    return token;
  };

  const synonymsOf = new Map();
  synonymGroups.forEach(group => {
    const stems = group.map(stem);
    stems.forEach(word => synonymsOf.set(word, stems.filter(other => other !== word)));
  });

  const normalize = value => {
    let normalized = String(value || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/['’]/g, '')
      .replace(/[^a-z0-9%+]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    spellingAliases.forEach((replacement, misspelling) => {
      normalized = normalized.replace(new RegExp(`\\b${misspelling}\\b`, 'g'), replacement);
    });
    return normalized;
  };

  const tokenize = value => normalize(value)
    .split(' ')
    .filter(token => token && !stopWords.has(token))
    .map(stem);

  const editDistance = (left, right) => {
    if (left === right) return 0;
    if (!left.length) return right.length;
    if (!right.length) return left.length;

    let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
    for (let row = 1; row <= left.length; row += 1) {
      const current = [row];
      for (let column = 1; column <= right.length; column += 1) {
        const cost = left[row - 1] === right[column - 1] ? 0 : 1;
        current[column] = Math.min(
          current[column - 1] + 1,
          previous[column] + 1,
          previous[column - 1] + cost
        );
      }
      previous = current;
    }
    return previous[right.length];
  };

  const tokenSimilarity = (queryToken, targetToken) => {
    if (queryToken === targetToken) return 1;
    if (queryToken.length >= 4 && targetToken.length >= 4 && (targetToken.startsWith(queryToken) || queryToken.startsWith(targetToken))) return .88;
    if (queryToken.length < 5 || targetToken.length < 5) return 0;
    if (Math.abs(queryToken.length - targetToken.length) > 3) return 0;
    const distance = editDistance(queryToken, targetToken);
    const similarity = 1 - distance / Math.max(queryToken.length, targetToken.length);
    return similarity >= .7 ? similarity : 0;
  };

  const searchableEntries = entries.map(entry => {
    const questionText = normalize(`${entry.question} ${entry.sourceQuestion || ''}`);
    const corpusText = normalize(`${entry.question} ${entry.sourceQuestion || ''} ${entry.answer} ${entry.topic} ${entry.article} ${entry.url}`);
    const questionTokens = tokenize(questionText);
    const corpusTokens = tokenize(corpusText);
    return {
      entry,
      questionText,
      questionTokens,
      questionSet: new Set(questionTokens),
      corpusText,
      corpusTokens,
      corpusSet: new Set(corpusTokens)
    };
  });

  // How rare each word is across all answers: rare words ("tallow") decide more than common ones ("skin").
  const documentFrequency = new Map();
  searchableEntries.forEach(record => record.corpusSet.forEach(token => {
    documentFrequency.set(token, (documentFrequency.get(token) || 0) + 1);
  }));
  const vocabulary = Array.from(documentFrequency.keys());
  const totalEntries = Math.max(searchableEntries.length, 1);
  const tokenWeight = token => {
    const frequency = documentFrequency.get(token);
    if (!frequency) return 1;
    return Math.min(1.6, .45 + Math.log((totalEntries + 1) / (frequency + 1)) / 4);
  };

  // For one query word: every vocabulary word it matches (exact, typo, prefix or synonym) and how well.
  const similarityCache = new Map();
  const similarWords = queryToken => {
    if (similarityCache.has(queryToken)) return similarityCache.get(queryToken);
    const matches = new Map();
    const consider = (candidate, factor) => {
      vocabulary.forEach(word => {
        const similarity = tokenSimilarity(candidate, word) * factor;
        if (similarity > (matches.get(word) || 0)) matches.set(word, similarity);
      });
    };
    consider(queryToken, 1);
    (synonymsOf.get(queryToken) || []).forEach(synonym => {
      if (documentFrequency.has(synonym)) matches.set(synonym, Math.max(matches.get(synonym) || 0, .92));
    });
    // a misspelled query word can still reach a synonym group through its closest spelling
    Array.from(matches.entries()).forEach(([word, similarity]) => {
      if (similarity < .7) return;
      (synonymsOf.get(word) || []).forEach(synonym => {
        if (documentFrequency.has(synonym)) matches.set(synonym, Math.max(matches.get(synonym) || 0, similarity * .9));
      });
    });
    if (similarityCache.size > 400) similarityCache.clear();
    similarityCache.set(queryToken, matches);
    return matches;
  };

  const bestIn = (tokenSet, matches) => {
    let best = 0;
    tokenSet.forEach(token => {
      const similarity = matches.get(token);
      if (similarity > best) best = similarity;
    });
    return best;
  };

  const prepareQuery = rawQuery => {
    const query = normalize(rawQuery);
    const tokens = Array.from(new Set(tokenize(query)));
    return {
      query,
      tokens: tokens.map(token => ({ token, weight: tokenWeight(token), matches: similarWords(token) }))
    };
  };

  const scoreEntry = (record, prepared) => {
    const { query, tokens } = prepared;
    if (!query || !tokens.length) return 0;
    if (record.questionText === query) return 400;

    let score = 0;
    if (query.length > 6 && record.questionText.includes(query)) score += 120;
    if (record.questionText.length > 8 && query.includes(record.questionText)) score += 80;

    let matchedWeight = 0;
    let totalWeight = 0;
    let questionWeight = 0;
    tokens.forEach(({ weight, matches }) => {
      const bestQuestionMatch = bestIn(record.questionSet, matches);
      const bestCorpusMatch = bestIn(record.corpusSet, matches);
      const best = Math.max(bestQuestionMatch, bestCorpusMatch * .72);
      totalWeight += weight;
      if (best >= .62) matchedWeight += weight;
      if (bestQuestionMatch >= .68) questionWeight += weight;
      score += best * weight * (bestQuestionMatch >= .68 ? 24 : 13);
    });

    const coverage = matchedWeight / totalWeight;
    score += coverage * 105 + (questionWeight / totalWeight) * 30;
    if (coverage < .5) score *= .48;
    return score;
  };

  const findMatches = rawQuery => {
    const prepared = prepareQuery(rawQuery);
    return searchableEntries
      .map(record => ({ entry: record.entry, score: scoreEntry(record, prepared), record }))
      .filter(item => item.score > 0)
      .sort((left, right) => right.score - left.score || left.entry.question.localeCompare(right.entry.question));
  };

  const isBroadQuery = rawQuery => {
    const normalizedQuery = normalize(rawQuery);
    const words = normalizedQuery.split(' ').filter(Boolean);
    const questionIntent = /^(can|could|do|does|how|is|are|should|what|whats|when|where|which|who|why|will|would)\b/.test(normalizedQuery);
    return !questionIntent && tokenize(normalizedQuery).length <= 2 && words.length <= 3;
  };

  const isCompleteBroadMatch = (record, rawQuery) => prepareQuery(rawQuery).tokens.every(({ token, matches }) =>
    record.corpusSet.has(token) || bestIn(record.corpusSet, matches) >= .88
  );

  const questionCoverage = (record, rawQuery) => {
    const { tokens } = prepareQuery(rawQuery);
    if (!tokens.length) return 0;
    let matched = 0;
    let total = 0;
    tokens.forEach(({ weight, matches }) => {
      total += weight;
      if (bestIn(record.questionSet, matches) >= .68) matched += weight;
    });
    return matched / total;
  };

  // Share of the stored question that the query accounts for: prefers "What is PDRN?" over a long side question.
  const questionPrecision = (record, rawQuery) => {
    const { tokens } = prepareQuery(rawQuery);
    if (!record.questionSet.size) return 0;
    let covered = 0;
    let total = 0;
    record.questionSet.forEach(questionToken => {
      const weight = tokenWeight(questionToken);
      total += weight;
      if (tokens.some(({ matches }) => (matches.get(questionToken) || 0) >= .68)) covered += weight;
    });
    return covered / total;
  };

  // Decide what to show for a query: one answer (+ related), a topic list, the closest answers, or nothing.
  const resolveQuery = rawQuery => {
    const query = String(rawQuery || '').trim();
    const matches = findMatches(query);
    if (!matches.length || matches[0].score < 34) return { kind: 'none', items: [] };

    if (isBroadQuery(query)) {
      const broadMatches = matches.filter(item => item.score >= 40 && isCompleteBroadMatch(item.record, query));
      if (broadMatches.length) return { kind: 'broad', items: broadMatches };
    }

    const specificMatches = matches
      .slice(0, 60)
      .map(item => {
        const coverage = questionCoverage(item.record, query);
        const precision = questionPrecision(item.record, query);
        const vague = /\b(it|this|they|them)\b/i.test(item.entry.question) ? .2 : 0;
        return { ...item, questionCoverage: coverage, rank: coverage + precision * .45 + Math.min(item.score, 400) / 1200 - vague };
      })
      .filter(item => item.questionCoverage >= .5 && item.score >= 48)
      .sort((left, right) => right.rank - left.rank);
    const best = specificMatches[0] || (matches[0].score >= 95 ? matches[0] : null);
    if (best) {
      const related = matches
        .filter(item => item.entry.id !== best.entry.id && item.score >= Math.max(48, best.score * .45))
        .slice(0, 3);
      return { kind: 'answer', items: [best, ...related] };
    }
    return { kind: 'closest', items: matches.filter(item => item.score >= 34).slice(0, 6) };
  };
  window.SH_QUICK_ANSWERS_SEARCH = { resolve: resolveQuery, count: entries.length };

  const clearElement = element => {
    while (element.firstChild) element.removeChild(element.firstChild);
  };

  const element = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (typeof text === 'string') node.textContent = text;
    return node;
  };

  const hideSuggestions = () => {
    suggestions.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    clearElement(suggestions);
  };

  const selectQuestion = (question, { focusResult = true } = {}) => {
    input.value = question;
    hideSuggestions();
    showAnswer(question, { focusResult });
  };

  const questionButton = (entry, className) => {
    const button = element('button', className);
    button.type = 'button';
    const question = element('strong', '', entry.question);
    const topic = element('span', '', entry.topic);
    button.append(question, topic);
    button.addEventListener('click', () => selectQuestion(entry.question));
    return button;
  };

  const popularQueries = [
    'Can salicylic acid treat acne?',
    'Why does my sunscreen pill?',
    'Can you tan at UV index 2?',
    'Is beef tallow good for skin?',
    'Do LED face masks work?',
    'Why does my moisturizer burn?'
  ];

  const renderPopular = () => {
    clearElement(result);
    const heading = element('h2', 'answer-state-heading', 'What are you curious about?');
    heading.id = 'answer-state-title';
    const copy = element('p', 'answer-state-copy', `Ask in your own words, or start with one of these popular questions. Search a topic to see every answer on it, or ask a full question for one precise match among ${entries.length.toLocaleString('en-US')} evidence-linked answers.`);
    const grid = element('div', 'popular-grid');
    const used = new Set();

    popularQueries.forEach(query => {
      const match = findMatches(query).find(item => !used.has(item.entry.id));
      if (!match) return;
      used.add(match.entry.id);
      grid.appendChild(questionButton(match.entry, 'popular-question'));
    });
    result.append(heading, copy, grid);
  };

  const renderNoMatch = query => {
    clearElement(result);
    const heading = element('h2', 'answer-state-heading', 'We have not covered that one yet.');
    heading.id = 'answer-state-title';
    const copy = element('p', 'answer-state-copy', `We could not find a reliable match for “${query}.” Try a shorter phrase, a product name, or browse the full blog instead.`);
    const link = element('a', 'answer-source-link', 'Browse all guides →');
    link.href = '/blog';
    link.style.marginTop = '24px';
    result.append(heading, copy, link);
  };

  const buildAnswerCard = (entry, { primary = false } = {}) => {
    const card = element('article', primary ? 'answer-card' : 'answer-card answer-result-card');
    const topic = element('span', 'answer-topic', entry.topic);
    const heading = element('h2', 'answer-question', entry.question);
    if (primary) heading.id = 'answer-state-title';
    const copy = element('p', 'answer-copy', entry.answer);

    const source = element('div', 'answer-source');
    const sourceCopy = element('div', 'answer-source-copy');
    sourceCopy.append(
      element('small', '', 'Full answer and context'),
      element('strong', '', entry.article)
    );
    const sourceLink = element('a', 'answer-source-link', 'Read the full guide →');
    sourceLink.href = entry.url;
    source.append(sourceCopy, sourceLink);
    card.append(topic, heading, copy, source);
    return card;
  };

  const focusAnswerPanel = () => {
    panel.scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth', block: 'start' });
  };

  const renderAnswer = (best, related = [], { focusResult = true } = {}) => {
    clearElement(result);
    result.appendChild(buildAnswerCard(best, { primary: true }));
    if (related.length) {
      result.appendChild(element('h3', 'answer-related-heading', 'Related answers'));
      const grid = element('div', 'answer-results-grid answer-related-grid');
      related.forEach(entry => grid.appendChild(buildAnswerCard(entry)));
      result.appendChild(grid);
    }

    result.appendChild(element('p', 'answer-note', 'This is a short educational summary. Open the linked guide for sources, limitations, safety details, and the complete explanation.'));
    if (focusResult) focusAnswerPanel();
  };

  const renderClosest = (query, matches, { focusResult = true } = {}) => {
    clearElement(result);
    const heading = element('h2', 'answer-state-heading', 'Closest answers we have');
    heading.id = 'answer-state-title';
    const copy = element('p', 'answer-state-copy', `No exact match for “${query}”, but these cover the same ground.`);
    const grid = element('div', 'answer-results-grid');
    matches.forEach(({ entry }) => grid.appendChild(buildAnswerCard(entry)));
    result.append(heading, copy, grid);
    result.appendChild(element('p', 'answer-note', 'Each short answer is grounded in the linked full guide. Open a guide for sources, limitations, safety details, and complete context.'));
    if (focusResult) focusAnswerPanel();
  };

  const renderBroadResults = (query, matches, { focusResult = true } = {}) => {
    clearElement(result);
    const heading = element('h2', 'answer-state-heading', `All answers about “${query}”`);
    heading.id = 'answer-state-title';
    const countLabel = `${matches.length} relevant ${matches.length === 1 ? 'answer' : 'answers'} found`;
    const count = element('p', 'answer-state-copy answer-results-count', countLabel);
    const grid = element('div', 'answer-results-grid');
    matches.forEach(({ entry }) => grid.appendChild(buildAnswerCard(entry)));
    result.append(heading, count, grid);
    result.appendChild(element('p', 'answer-note', 'Each short answer is grounded in the linked full guide. Open a guide for sources, limitations, safety details, and complete context.'));
    if (focusResult) focusAnswerPanel();
  };

  function showAnswer(rawQuery, { focusResult = true } = {}) {
    const query = String(rawQuery || '').trim();
    const url = new URL(window.location.href);
    if (query) url.searchParams.set('q', query);
    else url.searchParams.delete('q');
    window.history.replaceState({}, '', url);

    if (!query) {
      renderPopular();
      return;
    }

    const outcome = resolveQuery(query);
    if (outcome.kind === 'broad') renderBroadResults(query, outcome.items, { focusResult });
    else if (outcome.kind === 'answer') renderAnswer(outcome.items[0].entry, outcome.items.slice(1).map(item => item.entry), { focusResult });
    else if (outcome.kind === 'closest') renderClosest(query, outcome.items, { focusResult });
    else renderNoMatch(query);
  }

  const renderSuggestions = query => {
    const normalizedQuery = normalize(query);
    if (normalizedQuery.length < 2) {
      hideSuggestions();
      return;
    }

    const matches = findMatches(query).filter(item => item.score >= 34).slice(0, 6);
    clearElement(suggestions);
    if (!matches.length) {
      hideSuggestions();
      return;
    }

    matches.forEach(({ entry }) => {
      const button = element('button', 'answer-suggestion');
      button.type = 'button';
      button.setAttribute('role', 'option');
      button.append(element('span', '', entry.question), element('span', '', entry.topic));
      button.addEventListener('click', () => selectQuestion(entry.question));
      suggestions.appendChild(button);
    });
    suggestions.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  };

  form.addEventListener('submit', event => {
    event.preventDefault();
    hideSuggestions();
    showAnswer(input.value);
  });

  input.addEventListener('input', () => renderSuggestions(input.value));
  input.addEventListener('keydown', event => {
    if (event.key === 'Escape') hideSuggestions();
    if (event.key === 'ArrowDown' && !suggestions.hidden) {
      event.preventDefault();
      suggestions.querySelector('button')?.focus();
    }
  });

  suggestions.addEventListener('keydown', event => {
    const buttons = Array.from(suggestions.querySelectorAll('button'));
    const currentIndex = buttons.indexOf(document.activeElement);
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      buttons[(currentIndex + 1) % buttons.length]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (currentIndex <= 0) input.focus();
      else buttons[currentIndex - 1]?.focus();
    } else if (event.key === 'Escape') {
      hideSuggestions();
      input.focus();
    }
  });

  promptButtons.forEach(button => {
    button.addEventListener('click', () => selectQuestion(button.dataset.question || button.textContent));
  });

  document.addEventListener('pointerdown', event => {
    if (!event.target.closest('.answers-form-wrap')) hideSuggestions();
  });

  if (entries.length < 100) {
    clearElement(result);
    result.appendChild(element('p', 'answer-state-copy', 'Quick Answers are being updated. Please browse the full blog for now.'));
    return;
  }

  const initialQuery = new URLSearchParams(window.location.search).get('q');
  if (initialQuery) {
    input.value = initialQuery;
    showAnswer(initialQuery, { focusResult: false });
  } else {
    renderPopular();
  }
})();
