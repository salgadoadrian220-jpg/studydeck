/* =========================================================
   StudyDeck — Review engine (on-device, no API)
   Generates: Flashcards, MCQ, Identification, Enumeration, Summary
   Strategy: sentence scoring + key-term extraction + cloze deletion
   Works offline. Deterministic.
   ========================================================= */

const Review = (() => {

  const STOPWORDS = new Set([
    "the","a","an","and","or","but","is","are","was","were","be","been","being","to","of","in","on",
    "at","for","with","by","from","as","it","this","that","these","those","which","who","whom",
    "what","when","where","why","how","will","would","should","could","can","may","might","must",
    "have","has","had","do","does","did","not","no","yes","i","you","he","she","they","we","us",
    "them","his","her","its","their","our","my","your","if","then","than","so","because","since",
    "while","during","about","into","over","under","between","through","against","also","too",
    "very","just","more","less","some","any","each","every","such","only","own","same","other",
    "another","both","either","neither","all","any","most","few","many","much","here","there",
    "now","then","still","already","yet","again","once","ever","never","always","often","sometimes"
  ]);

  function tokenize(text) {
    return (text || "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s']/gu, " ")
      .split(/\s+/)
      .filter(w => w && w.length > 1 && !STOPWORDS.has(w));
  }

  function splitSentences(text) {
    return (text || "")
      .replace(/\s+/g, " ")
      .split(/(?<=[.!?])\s+|\n+/)
      .map(s => s.trim())
      .filter(s => s.length > 3);
  }

  function topKeywords(text, n = 15) {
    const tokens = tokenize(text);
    const freq = {};
    tokens.forEach(t => { freq[t] = (freq[t] || 0) + 1; });
    return Object.entries(freq)
      .sort((a,b) => b[1] - a[1])
      .slice(0, n)
      .map(([w]) => w);
  }

  function summarize(text, maxSentences = 6) {
    const sents = splitSentences(text);
    if (sents.length <= maxSentences) return sents;
    const kws = topKeywords(text, 20);
    const kwSet = new Set(kws);
    const scored = sents.map((s, i) => {
      const words = tokenize(s);
      let score = 0;
      for (const w of words) if (kwSet.has(w)) score += 2;
      // prefer first 50% of document slightly
      score += (1 - i / sents.length) * 0.5;
      // longer sentences slightly
      score += Math.min(words.length / 30, 1);
      return { s, score, i };
    });
    scored.sort((a,b) => b.score - a.score);
    return scored.slice(0, maxSentences).sort((a,b) => a.i - b.i).map(x => x.s);
  }

  /* ---------- Topic segmentation by keyword cohesion ---------- */
  function segmentByTopics(text, count = 3) {
    const sents = splitSentences(text);
    if (sents.length === 0) return [];
    const kws = topKeywords(text, 30);
    const groups = [];
    const groupSize = Math.max(2, Math.ceil(sents.length / count));
    for (let i = 0; i < sents.length; i += groupSize) {
      const chunk = sents.slice(i, i + groupSize);
      const tag = kws[Math.floor(i / groupSize) % kws.length] || "Topic";
      groups.push({ title: titlecase(tag + " " + "Notes"), sentences: chunk });
    }
    return groups;
  }

  function titlecase(s) { return s.replace(/\b\w/g, c => c.toUpperCase()); }

  /* ---------- Generators ---------- */

  // Flashcards: take definitions ("X is Y" / "X: Y" / "X means Y" / "X — Y")
  function flashcards(text) {
    const sents = splitSentences(text);
    const out = [];
    const defRegexes = [
      /^([A-Z][\w\s\-/'&]{2,40})\s+(?:is|are|means|refers to|defined as|involves)\s+(.{5,})$/i,
      /^([A-Z][\w\s\-/'&]{2,40})\s*[:\-—]\s+(.{5,})$/,
    ];
    for (const s of sents) {
      for (const re of defRegexes) {
        const m = s.match(re);
        if (m) {
          out.push({ front: m[1].trim(), back: m[2].replace(/[.\s]+$/, "").trim() });
          break;
        }
      }
    }
    // fallback: key-term → next sentence
    const kws = topKeywords(text, 8);
    if (out.length < 5) {
      for (const kw of kws) {
        const idx = sents.findIndex(s => s.toLowerCase().includes(kw));
        if (idx >= 0 && idx < sents.length - 1) {
          out.push({ front: "What is " + kw + "?", back: sents[idx + 1].replace(/[.\s]+$/, "") });
        }
      }
    }
    return out.slice(0, 20);
  }

  // MCQ: take any sentence, blank out a key noun (long, rare, capitalized)
  function mcqs(text, count = 10) {
    const sents = splitSentences(text);
    const kws = topKeywords(text, 30);
    const kwSet = new Set(kws);
    const out = [];
    for (const s of sents) {
      if (out.length >= count) break;
      const words = s.split(/\s+/);
      // find candidate answer token
      let ansIdx = -1;
      let ansWord = "";
      for (let i = 0; i < words.length; i++) {
        const w = words[i].replace(/[^\w]/g, "").toLowerCase();
        if (kwSet.has(w) && w.length >= 4) {
          ansIdx = i; ansWord = words[i].replace(/[^\w]/g, ""); break;
        }
      }
      if (ansIdx === -1) continue;
      if (!ansWord || ansWord.length < 3) continue;
      const promptWords = words.map((w,i) => i === ansIdx ? "_____" : w);
      const prompt = promptWords.join(" ").replace(/\s+([.,;:!?])/g, "$1");
      const distractors = kws
        .filter(k => k !== ansWord.toLowerCase() && Math.abs(k.length - ansWord.length) <= 4)
        .slice(0, 3);
      if (distractors.length < 3) continue;
      const ansDisplay = titleCase(ansWord);
      const opts = shuffle([ansDisplay, ...distractors.map(titleCase)]).slice(0, 4);
      out.push({ q: prompt, options: opts, answer: ansDisplay });
    }
    return out;
  }

  function titleCase(w) { return (w || "").charAt(0).toUpperCase() + (w || "").slice(1); }

  // Identification: What is X? — pull key terms + a following sentence
  function identification(text, count = 10) {
    const sents = splitSentences(text);
    const kws = topKeywords(text, Math.max(count, 12));
    const out = [];
    for (const kw of kws) {
      if (out.length >= count) break;
      const idx = sents.findIndex(s => s.toLowerCase().includes(kw));
      if (idx >= 0) {
        out.push({ q: "What is " + kw + "?", a: sents[idx].replace(/[.\s]+$/, "") });
      }
    }
    return out;
  }

  // Enumeration: find sentences with list-like data (commas / numbers)
  function enumeration(text, count = 6) {
    const sents = splitSentences(text);
    const out = [];
    for (const s of sents) {
      if (out.length >= count) break;
      // find colon or comma-list
      if (/:\s/.test(s) || /,\s.*,\s/.test(s) || /(Include|Examples?|Such as|For example)\b/i.test(s)) {
        const q = s.split(/[:\n]/)[0].trim();
        if (q.length < 4) continue;
        const items = s
          .split(/[:,]/)
          .slice(1)
          .map(x => x.replace(/^\s*(include|e\.g\.|example|such as|i\.e\.)\s*/i, "").trim().replace(/[.\s]+$/, ""))
          .filter(x => x.length > 1 && x.length < 80);
        if (items.length >= 2) {
          out.push({ q: "Enumerate: " + q, a: items });
        }
      }
    }
    return out;
  }

  // Summary: 1) topic-grouped bullets, 2) key takeaways, 3) key terms
  function summary(text) {
    const kws = topKeywords(text, 10).map(titlecase);
    const groups = segmentByTopics(text, 3);
    const takeaways = summarize(text, 5);
    return { topics: groups, takeaways, terms: kws };
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /* ---------- Generate everything for a given text ---------- */
  function generateAll(text) {
    return {
      summary:   summary(text),
      flashcards: flashcards(text),
      mcqs:       mcqs(text, 10),
      ident:     identification(text, 10),
      enum:      enumeration(text, 6),
    };
  }

  return { generateAll, summary, flashcards, mcqs, identification, enumeration, topKeywords };
})();
