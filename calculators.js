(() => {
  'use strict';

  // Arithmetic and input rules follow the reviewed offline sheet, revision 2026-12-22.1.
  const formats = {
    bmi: {name: 'ИМТ', places: 1, unit: 'кг/м²', sample: ['72', '180']},
    bsa: {name: 'ППТ по Мостеллеру', places: 2, unit: 'м²', sample: ['80', '180']},
    nonhdl: {name: 'ХС не-ЛПВП', places: 2, sample: ['5,2', '1,3'], mg: ['190', '52']}
  };
  const lipids = {mmol: 'ммоль/л', mg: 'мг/дл'};
  const messages = {
    required: 'Заполните оба поля.',
    number: 'Введите число. Дробную часть можно отделить точкой или запятой.',
    negative: 'Отрицательное значение недопустимо.',
    positive: 'Масса тела и рост должны быть больше нуля.',
    height: 'Введите рост в сантиметрах без начального нуля, например 170 вместо 1,70.',
    scale: 'Введите не больше трёх цифр перед разделителем и не больше трёх после него.',
    order: 'Холестерин ЛПВП не может быть выше общего холестерина. Проверьте числа, единицы и порядок полей.'
  };

  function parse(value, i, isLipid) {
    const s = value.trim();
    if (!s) return {err: 'required', i};
    if (s.startsWith('-') || s.startsWith('−')) return {err: 'negative', i};
    if (!/^[0-9]+([.,][0-9]+)?$/.test(s)) return {err: 'number', i};
    const [z, f = ''] = s.split(/[.,]/);
    if (z.length > 3 || f.length > 3) return {err: 'scale', i};
    const x = BigInt(z + f.padEnd(3, '0'));
    if (!isLipid && x === 0n) return {err: 'positive', i};
    if (!isLipid && i === 1 && (z.length < 2 || z[0] === '0')) return {err: 'height', i};
    const cleaned = String(Number(z)) + (f ? ',' + f : '');
    return {x, cleaned};
  }

  // Round the exact rational number (or its square root) once, half up.
  function rounded(n, d, root) {
    if (!root) return (2n * n + d) / (2n * d);
    let lo = 0n, hi = 1n;
    while (hi * hi * d <= n) hi *= 2n;
    while (hi - lo > 1n) {
      const mid = (hi + lo) / 2n;
      if (mid * mid * d <= n) lo = mid;
      else hi = mid;
    }
    return 4n * n >= (2n * lo + 1n) ** 2n * d ? hi : lo;
  }

  function compute(kind, first, second) {
    const a = parse(first, 0, kind === 'nonhdl');
    const b = parse(second, 1, kind === 'nonhdl');
    if (a.err) return a;
    if (b.err) return b;
    if (kind === 'nonhdl' && b.x > a.x) return {err: 'order', i: 1};

    const place = formats[kind].places, pow = 10n ** BigInt(place), scale = 1000n;
    let n, d, line;
    if (kind === 'bmi') {
      n = a.x * 10000n * scale * pow;
      d = b.x * b.x;
      line = a.cleaned + ' × 10 000 / ' + b.cleaned + '²';
    } else if (kind === 'bsa') {
      n = a.x * b.x * pow * pow;
      d = 3600n * scale * scale;
      line = '√[(' + b.cleaned + ' × ' + a.cleaned + ') / 3600]';
    } else {
      n = (a.x - b.x) * pow;
      d = scale;
      line = a.cleaned + ' − ' + b.cleaned;
    }
    const r = rounded(n, d, kind === 'bsa');
    const value = r === 0n && n > 0n
      ? '< 0,' + '0'.repeat(place - 1) + '1'
      : String(r / pow) + ',' + String(r % pow).padStart(place, '0');
    return {value, line};
  }

  function node(tag, name, text = '') {
    const el = document.createElement(tag);
    if (name) el.className = 'medu-calc__' + name;
    el.textContent = text;
    return el;
  }

  function mount(root, index) {
    const kind = root.dataset.calc;
    if (!Object.prototype.hasOwnProperty.call(formats, kind) || root.firstElementChild) return;
    const spec = formats[kind], isLipid = kind === 'nonhdl';
    const panel = node('div', 'panel');
    panel.setAttribute('role', 'group');
    panel.setAttribute('aria-label', 'Калькулятор. ' + spec.name);

    const select = node('select', 'select');
    if (isLipid) {
      const choice = node('label', 'choice', 'Единицы для обоих полей');
      select.autocomplete = 'off';
      for (const [key, unit] of Object.entries(lipids)) {
        const option = node('option', '', unit);
        option.value = key;
        select.append(option);
      }
      choice.append(select);
      panel.append(choice);
    }

    const names = isLipid ? ['Общий холестерин', 'Холестерин ЛПВП'] : ['Масса тела', 'Рост'];
    const suffixes = [], fields = node('div', 'fields');
    const inputs = names.map((name, i) => {
      const label = node('label', 'field', name);
      const box = node('span', 'box');
      const input = node('input', 'input');
      input.type = 'text';
      input.inputMode = 'decimal';
      input.enterKeyHint = i ? 'done' : 'next';
      input.autocomplete = 'off';
      input.spellcheck = false;
      input.required = true;
      const suffix = node('span', 'unit');
      suffixes.push(suffix);
      box.append(input, suffix);
      label.append(box);
      fields.append(label);
      return input;
    });
    const hint = node('div', 'hint', isLipid
      ? 'При смене единиц оба поля очистятся. Пересчёта между единицами нет.'
      : 'Дробную часть можно отделить запятой или точкой.');
    hint.id = 'medu-calc-hint-' + index;
    const error = node('div', 'error');
    error.id = 'medu-calc-error-' + index;
    error.setAttribute('role', 'alert');

    const actions = node('div', 'actions');
    const run = node('button', 'run', 'Рассчитать');
    const clear = node('button', 'clear', 'Очистить');
    const sample = node('button', 'sample', 'Подставить пример');
    for (const button of [run, clear, sample]) {
      button.type = 'button';
      actions.append(button);
    }

    const result = node('div', 'result');
    result.setAttribute('role', 'status');
    result.setAttribute('aria-atomic', 'true');
    const privacy = node('div', 'privacy', 'Расчёт выполняется в браузере. Калькулятор не сохраняет и не отправляет введённые значения.');
    panel.append(fields, hint, error, actions, result, privacy);
    const example = () => isLipid && select.value === 'mg' ? spec.mg : spec.sample;

    function resetResult() {
      result.replaceChildren();
      error.textContent = '';
      for (const input of inputs) {
        input.removeAttribute('aria-invalid');
        input.setAttribute('aria-describedby', hint.id);
      }
    }

    function reset() {
      resetResult();
      inputs.forEach((input, i) => {
        input.value = '';
        input.placeholder = 'Например, ' + example()[i];
        suffixes[i].textContent = isLipid ? lipids[select.value] : (i ? 'см' : 'кг');
      });
    }

    function calculate() {
      resetResult();
      const answer = compute(kind, inputs[0].value, inputs[1].value);
      if (answer.err) {
        const field = inputs[answer.i];
        error.textContent = messages[answer.err];
        field.setAttribute('aria-invalid', 'true');
        field.setAttribute('aria-describedby', error.id);
        field.focus();
        return;
      }
      const unit = isLipid ? lipids[select.value] : spec.unit;
      const main = node('div', 'reading');
      main.append(node('strong', 'value', answer.value), node('span', 'units', unit));
      result.append(node('div', 'name', spec.name), main, node('div', 'line', answer.line));
    }

    inputs.forEach((input, i) => {
      input.addEventListener('input', resetResult);
      input.addEventListener('keydown', event => {
        if (event.key !== 'Enter' || event.isComposing) return;
        event.preventDefault();
        if (i === 0 && !inputs[1].value) inputs[1].focus();
        else calculate();
      });
    });
    select.addEventListener('change', reset);
    run.addEventListener('click', calculate);
    clear.addEventListener('click', () => { reset(); inputs[0].focus(); });
    sample.addEventListener('click', () => {
      inputs.forEach((input, i) => { input.value = example()[i]; });
      calculate();
    });
    window.addEventListener('pagehide', reset);
    window.addEventListener('pageshow', event => { if (event.persisted) reset(); });
    reset();
    root.append(panel);
  }

  const start = () => document.querySelectorAll('.medu-calc[data-calc]').forEach(mount);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once: true});
  else start();
})();
