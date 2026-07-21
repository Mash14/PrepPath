// ============================================
// ANALYZE.JS — Core app logic for all 3 stages
// Depends on: prompts.js (must load before this file)
// ============================================

let jdInput = { text: '' };
let resumeInput = { text: '' };
let sessionContext = { jobDescriptionBlock: null, resumeBlock: null, roleTitle: '' };
let questionsById = {};

function showError(msg) {
  const bar = document.getElementById('errorBar');
  bar.textContent = msg;
  bar.style.display = 'block';
}

function escHtml(str) {
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ── Build a text content block for a given input ──
function buildContentBlock(state, label) {
  return [{ type: 'text', text: `${label}:\n\n${state.text}` }];
}

// ── Stage 1 → Analysis ──
async function runAnalysis() {
  const jdText = document.getElementById('jdText').value.trim();
  const resumeText = document.getElementById('resumeText').value.trim();
  jdInput.text = jdText;
  resumeInput.text = resumeText;

  const jdReady = jdText.length > 20;
  const resumeReady = resumeText.length > 20;

  document.getElementById('errorBar').style.display = 'none';

  if (!jdReady || !resumeReady) {
    showError('Please paste both a job description and a resume before analyzing.');
    return;
  }

  const btn = document.getElementById('analyzeBtn');
  btn.disabled = true;
  btn.innerHTML = 'Analyzing…';
  document.getElementById('loadingNote').classList.add('active');

  const jdBlock = buildContentBlock(jdInput, 'Job Description');
  const resumeBlock = buildContentBlock(resumeInput, 'Resume');
  sessionContext.jobDescriptionBlock = jdBlock;
  sessionContext.resumeBlock = resumeBlock;

  const content = [
    ...jdBlock,
    ...resumeBlock,
    { type: 'text', text: 'Analyze this job description and resume together, and return the JSON as instructed.' }
  ];

  try {
    const response = await callClaude(ANALYSIS_PROMPT, content);
    const parsed = parseJsonResponse(response);
    sessionContext.roleTitle = parsed.role_title;
    renderResults(parsed);
    goToStage('results');
  } catch (err) {
    showError('Something went wrong: ' + (err.message || 'Please try again.'));
  } finally {
    btn.disabled = false;
    btn.innerHTML = 'Analyze &amp; Prepare Me';
    document.getElementById('loadingNote').classList.remove('active');
  }
}

async function callClaude(systemPrompt, content, isRetry = false) {
  try {
    const response = await fetch(getApiEndpoint(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system: systemPrompt,
        messages: [{ role: 'user', content }]
      })
    });
    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err?.error?.message || `API error ${response.status}`);
    }
    const data = await response.json();
    return data.content.map(b => b.text || '').join('').trim();
  } catch (err) {
    if (!isRetry) {
      console.log('First attempt failed, retrying once:', err.message);
      await new Promise(r => setTimeout(r, 500));
      return callClaude(systemPrompt, content, true);
    }
    throw err;
  }
}

function parseJsonResponse(raw) {
  const clean = raw.replace(/```json|```/g, '').trim();
  return JSON.parse(clean);
}

// Override this in the test build to point at api.anthropic.com directly
function getApiEndpoint() { return '/api/analyze'; }

// ── Stage navigation ──
function goToStage(stage) {
  document.querySelectorAll('.stage').forEach(s => s.hidden = true);
  document.getElementById('stage-' + stage).hidden = false;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function startOver() {
  jdInput = { text: '' };
  resumeInput = { text: '' };
  document.getElementById('jdText').value = '';
  document.getElementById('resumeText').value = '';
  goToStage('input');
}

// ── Render results stage ──
function renderResults(data) {
  document.getElementById('resultsGreeting').textContent = `Nice work, ${data.candidate_name}.`;
  document.getElementById('resultsRole').innerHTML = `Prep set built for <span>${escHtml(data.role_title)}</span>`;

  questionsById = {};
  data.questions.forEach(q => { questionsById[q.id] = q.question; });

  const generalQs = data.questions.filter(q => q.type === 'general');
  const tailoredQs = data.questions.filter(q => q.type === 'tailored');

  document.getElementById('generalQuestions').innerHTML = generalQs.map(q => questionCardHtml(q)).join('');
  document.getElementById('tailoredQuestions').innerHTML = tailoredQs.map(q => questionCardHtml(q)).join('');

  document.getElementById('resumeSuggestions').innerHTML = data.resume_suggestions.map(s => `
    <div class="suggestion-item card">
      <strong>${escHtml(s.title)}</strong>
      <p>${escHtml(s.detail)}</p>
    </div>
  `).join('');

  document.getElementById('updatedResumeBox').textContent = data.updated_resume;
  window._updatedResumeText = data.updated_resume;
}

function questionCardHtml(q) {
  return `
    <div class="question-card card" id="qcard-${q.id}">
      <p class="question-text">${escHtml(q.question)}</p>
      <div class="practice-choice">
        <button class="choice-btn" onclick="openPractice('${q.id}', 'myself')">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z"/></svg>
          Answer it myself
        </button>
        <button class="choice-btn" onclick="openPractice('${q.id}', 'sample')">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.5 9a2.5 2.5 0 0 1 5 0c0 1.5-2.5 2-2.5 3.5"/><path d="M12 17h.01"/></svg>
          Show me a strong answer
        </button>
      </div>
      <div class="practice-panel" id="panel-${q.id}"></div>
    </div>
  `;
}

// ── Practice mode: per-question ──
function openPractice(qId, kind) {
  const question = questionsById[qId];
  const panel = document.getElementById('panel-' + qId);
  panel.classList.add('active');

  if (kind === 'myself') {
    panel.innerHTML = `
      <textarea class="answer-textarea" id="answer-${qId}" placeholder="Type your answer here..."></textarea>
      <button class="submit-answer-btn" onclick="submitAnswer('${qId}')">Get Feedback</button>
      <div id="feedbackResult-${qId}"></div>
    `;
  } else {
    panel.innerHTML = `<div class="mini-loading"><span class="mini-dot"></span> Generating a strong answer…</div>`;
    generateSampleAnswer(qId, question);
  }
}

async function submitAnswer(qId) {
  const question = questionsById[qId];
  const answer = document.getElementById('answer-' + qId).value.trim();
  if (!answer) return;

  const btn = document.querySelector(`#panel-${qId} .submit-answer-btn`);
  btn.disabled = true;
  btn.textContent = 'Getting feedback…';

  const content = [
    ...sessionContext.jobDescriptionBlock,
    ...sessionContext.resumeBlock,
    { type: 'text', text: `Interview question: "${question}"\n\nCandidate's answer: "${answer}"\n\nGive feedback as instructed.` }
  ];

  try {
    const response = await callClaude(FEEDBACK_PROMPT, content);
    const parsed = parseJsonResponse(response);
    document.getElementById('feedbackResult-' + qId).innerHTML = `
      <div class="feedback-box">
        <div class="fb-row"><strong>What worked</strong>${escHtml(parsed.strengths)}</div>
        <div class="fb-row"><strong>What to improve</strong>${escHtml(parsed.improvements)}</div>
        <div class="fb-row"><strong>Try this</strong>${escHtml(parsed.tip)}</div>
      </div>
    `;
  } catch (err) {
    document.getElementById('feedbackResult-' + qId).innerHTML = `<p style="color:#FFA79F; font-size:13px;">Couldn't get feedback: ${escHtml(err.message)}</p>`;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Get Feedback';
  }
}

async function generateSampleAnswer(qId, question) {
  const content = [
    ...sessionContext.jobDescriptionBlock,
    ...sessionContext.resumeBlock,
    { type: 'text', text: `Interview question: "${question}"\n\nWrite a strong sample answer as instructed.` }
  ];

  try {
    const response = await callClaude(SAMPLE_ANSWER_PROMPT, content);
    const parsed = parseJsonResponse(response);
    document.getElementById('panel-' + qId).innerHTML = `
      <div class="sample-box">
        <strong>Sample answer</strong>
        ${escHtml(parsed.sample_answer)}
      </div>
    `;
  } catch (err) {
    document.getElementById('panel-' + qId).innerHTML = `<p style="color:#FFA79F; font-size:13px;">Couldn't generate an answer: ${escHtml(err.message)}</p>`;
  }
}

function copyResume() {
  navigator.clipboard.writeText(window._updatedResumeText || '');
  const btn = document.getElementById('copyResumeBtn');
  const original = btn.innerHTML;
  btn.textContent = 'Copied!';
  setTimeout(() => { btn.innerHTML = original; }, 1800);
}
