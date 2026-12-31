/* Quiz: each press of the button shows one random question. */
const quiz = $('quiz');
let deck = [];
let question = null;

const shuffle = list => {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
};

function nextQuestion() {
  // Work through a shuffled deck, so nothing repeats until every question has come up.
  if (!deck.length) {
    deck = shuffle([...QUIZ]);
    if (deck.at(-1) === question) deck.reverse();
  }
  question = deck.pop();

  $('q-text').textContent = question.q;
  $('q-hint').textContent = question.hint;
  $('q-hint').hidden = true;
  $('q-show-hint').hidden = false;
  $('q-result').textContent = '';
  $('q-result').className = 'q-result';
  $('q-view').hidden = true;
  $('q-note').hidden = lang === 'vi';
  $('q-options').replaceChildren(...shuffle([0, 1, 2, 3]).map(index => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = question.options[index];
    b.dataset.index = index;
    b.addEventListener('click', () => answer(index));
    return b;
  }));

  if (!quiz.open) quiz.showModal();
  quiz.scrollTop = 0;
  $('q-text').focus();
}

function answer(index) {
  const correct = index === question.answer;
  for (const b of $('q-options').children) {
    const i = Number(b.dataset.index);
    b.disabled = true;
    if (i === question.answer) b.classList.add('right');
    else if (i === index) b.classList.add('wrong');
  }
  $('q-result').textContent = correct ? t.correct : t.wrong(question.options[question.answer]);
  $('q-result').classList.add(correct ? 'right' : 'wrong');
  $('q-show-hint').hidden = true;
  $('q-hint').hidden = false;
  const { name } = text(elements[question.z - 1]);
  $('q-view').textContent = t.viewElement(name);
  $('q-view').hidden = false;
  $('q-next').focus();
}

$('quiz-open').addEventListener('click', nextQuestion);
$('q-next').addEventListener('click', nextQuestion);
$('q-close').addEventListener('click', () => quiz.close());
$('q-show-hint').addEventListener('click', () => {
  $('q-hint').hidden = false;
  $('q-show-hint').hidden = true;
});
$('q-view').addEventListener('click', () => {
  quiz.close();
  open(elements[question.z - 1]);
});
quiz.addEventListener('click', e => { if (e.target === quiz) quiz.close(); });
