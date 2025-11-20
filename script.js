class LCGGenerator {
  constructor(multiplier, increment, modulus, seed) {
    this.multiplier = multiplier;
    this.increment = increment;
    this.modulus = modulus;
    this.seed = seed;
  }

  generate(count) {
    const values = [];
    let current = this.seed;

    for (let i = 0; i < count; i += 1) {
      current = (this.multiplier * current + this.increment) % this.modulus;
      values.push(current);
    }

    return values;
  }

  generateNormalized(count) {
    const rawValues = this.generate(count);
    return rawValues.map((value) => ({
      raw: value,
      normalized: value / this.modulus,
    }));
  }
}

class ScatterPlot {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  clear() {
    const { width, height } = this.canvas;
    this.ctx.clearRect(0, 0, width, height);
    this.drawAxes();
  }

  drawAxes() {
    const { ctx, canvas } = this;
    ctx.save();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
    ctx.lineWidth = 1;

    ctx.beginPath();
    ctx.moveTo(40, canvas.height - 30);
    ctx.lineTo(canvas.width - 20, canvas.height - 30);
    ctx.moveTo(40, canvas.height - 30);
    ctx.lineTo(40, 20);
    ctx.stroke();
    ctx.restore();
  }

  plot(data) {
    this.clear();

    if (!data.length) return;

    const padding = { left: 40, right: 20, top: 20, bottom: 30 };
    const width = this.canvas.width - padding.left - padding.right;
    const height = this.canvas.height - padding.top - padding.bottom;

    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = '#4a63e7';

    data.forEach(({ normalized }, index) => {
      const x = padding.left + (index / Math.max(data.length - 1, 1)) * width;
      const y = padding.top + (1 - normalized) * height;

      ctx.beginPath();
      ctx.arc(x, y, 4, 0, 2 * Math.PI);
      ctx.fill();
    });

    ctx.restore();
  }
}

// --- Helper: siguiente potencia de 2 >= n (mínimo 2) ---
function nextPow2(n) {
  if (!Number.isFinite(n) || n < 1) return 2;
  // Evita bucles: usa log2 -> ceil -> potencia
  return Math.max(2, 2 ** Math.ceil(Math.log2(n)));
}

class App {
  constructor() {
    this.form = document.getElementById('lcg-form');
    this.errorMessage = document.getElementById('form-error');
    this.resultsContainer = document.getElementById('results-container');
    this.resetButton = document.getElementById('reset-btn');
    this.retryButton = document.getElementById('retry-btn');
    this.validationSummary = document.getElementById('validation-summary');
    this.validationDetails = document.getElementById('validation-details');
    this.canvas = document.getElementById('scatter-canvas');

    this.plot = new ScatterPlot(this.canvas);
    this.lastParams = null;

    this.handleSubmit = this.handleSubmit.bind(this);
    this.handleReset = this.handleReset.bind(this);
    this.handleRetry = this.handleRetry.bind(this);

    this.form.addEventListener('submit', this.handleSubmit);
    this.resetButton.addEventListener('click', this.handleReset);
    this.retryButton.addEventListener('click', this.handleRetry);

    // >>> nuevo: cuando cambia count, recalcular m y pintarlo en el input readonly
    this.form.count.addEventListener('input', () => {
      const countVal = Number(this.form.count.value);
      if (Number.isInteger(countVal) && countVal >= 1) {
        this.form.modulus.value = String(nextPow2(countVal));
      } else {
        this.form.modulus.value = '';
      }
    });

    // Inicializa m en base al valor inicial de count
    (() => {
      const initialCount = Number(this.form.count.value);
      this.form.modulus.value = String(nextPow2(initialCount));
    })();

    this.plot.clear();
    this.resetValidationUI();
  }

  getInputValues() {
    const seed = this.form.seed.value.trim();
    const multiplier = this.form.multiplier.value.trim();
    const increment = this.form.increment.value.trim();
    const count = this.form.count.value.trim();
    // Ojo: NO tomamos modulus del form para la lógica (solo para mostrar)
    return { seed, multiplier, increment, count };
  }

  validateInputs({ seed, multiplier, increment, count }) {
    const parsed = {
      seed: Number(seed),
      multiplier: Number(multiplier),
      increment: Number(increment),
      count: Number(count),
    };

    // Solo enteros válidos
    const invalidField = Object.entries(parsed).find(
      ([, v]) => !Number.isFinite(v) || !Number.isInteger(v)
    );
    if (invalidField) {
      throw new Error('Todos los parámetros deben ser enteros (sin decimales).');
    }

    // No negativos
    if (parsed.seed < 0 || parsed.multiplier < 0 || parsed.increment < 0 || parsed.count < 1) {
      throw new Error('Valores inválidos: no se permiten negativos y la cantidad debe ser ≥ 1.');
    }

    // Calcular m = 2^ceil(log2(count))
    const modulus = nextPow2(parsed.count);

    // Validar semilla respecto de m
    if (parsed.seed < 0 || parsed.seed >= modulus) {
      throw new Error(`La semilla debe cumplir 0 ≤ semilla < módulo (m = ${modulus}).`);
    }

    // Reflejar m en el input readonly por si aún no se actualizó
    this.form.modulus.value = String(modulus);

    return { ...parsed, modulus };
  }

  displayResults(data) {
    this.resultsContainer.innerHTML = '';
    const fragment = document.createDocumentFragment();

    data.forEach((value, index) => {
      const item = document.createElement('div');
      item.className = 'result-item';

      const rawSpan = document.createElement('span');
      rawSpan.textContent = `X${index + 1}: ${value.raw}`;

      const valueSpan = document.createElement('span');
      valueSpan.textContent = `u${index + 1}: ${value.normalized.toFixed(5)}`;

      item.appendChild(rawSpan);
      item.appendChild(valueSpan);
      fragment.appendChild(item);
    });

    this.resultsContainer.appendChild(fragment);
  }

  updateValidationUI({ isValid, uniform, independent, mean, variance }) {
    this.validationSummary.textContent = isValid
      ? 'Números válidos según las pruebas'
      : 'Números no válidos; revisa los parámetros';

    this.validationSummary.classList.toggle('error', !isValid);

    this.validationDetails.innerHTML = `
      <li>Uniformidad: ${uniform.passed ? 'OK' : 'Fallo'} (χ² = ${uniform.chiSquare.toFixed(
      2
    )}, límite ${uniform.criticalValue.toFixed(2)})</li>
      <li>Independencia: ${independent.passed ? 'OK' : 'Fallo'} (r = ${independent.correlation.toFixed(
      3
    )}, umbral ${independent.threshold})</li>
      <li>Media: ${mean.passed ? 'OK' : 'Fallo'} (z = ${mean.zScore.toFixed(3)}, umbral ${mean.threshold})</li>
      <li>Varianza: ${variance.passed ? 'OK' : 'Fallo'} (χ² = ${variance.chiSquare.toFixed(
      2
    )}, rango [${variance.lowerBound.toFixed(2)}, ${variance.upperBound.toFixed(2)}])</li>
    `;

    this.retryButton.disabled = isValid || !this.lastParams;
  }

  resetValidationUI() {
    this.validationSummary.textContent = 'Pendiente de validación';
    this.validationSummary.classList.remove('error');
    this.validationDetails.innerHTML =
      '<li>Uniformidad: pendiente</li><li>Independencia: pendiente</li><li>Media: pendiente</li><li>Varianza: pendiente</li>';
    this.retryButton.disabled = true;
  }

  performUniformityTest(values) {
    const bins = 10;
    const counts = Array.from({ length: bins }, () => 0);
    values.forEach((v) => {
      const index = Math.min(bins - 1, Math.floor(v * bins));
      counts[index] += 1;
    });

    const expected = values.length / bins;
    const chiSquare = counts.reduce((acc, obs) => acc + (obs - expected) ** 2 / (expected || 1), 0);
    const criticalValue = 16.92; // chi-cuadrado con 9 gl al 95%
    return { passed: chiSquare < criticalValue, chiSquare, criticalValue };
  }

  performIndependenceTest(values) {
    if (values.length < 2) return { passed: true, correlation: 0, threshold: 0.1 };

    const x = values.slice(0, -1);
    const y = values.slice(1);
    const mean = (arr) => arr.reduce((acc, v) => acc + v, 0) / arr.length;
    const meanX = mean(x);
    const meanY = mean(y);
    const cov = x.reduce((acc, v, i) => acc + (v - meanX) * (y[i] - meanY), 0) / x.length;
    const std = (arr, m) => Math.sqrt(arr.reduce((acc, v) => acc + (v - m) ** 2, 0) / arr.length);
    const corr = cov / (std(x, meanX) * std(y, meanY) || 1);

    const threshold = 0.1;
    return { passed: Math.abs(corr) < threshold, correlation: corr, threshold };
  }

  performMeanTest(values) {
    if (!values.length) {
      return { passed: false, zScore: Number.NaN, threshold: '±1.96' };
    }

    const mean = values.reduce((acc, v) => acc + v, 0) / values.length;
    const stdError = Math.sqrt(1 / (12 * values.length));
    const zScore = Math.abs(mean - 0.5) / (stdError || 1);
    const threshold = '±1.96';

    return { passed: zScore <= 1.96, zScore, threshold };
  }

  performVarianceTest(values) {
    if (values.length < 2) {
      return {
        passed: false,
        chiSquare: Number.NaN,
        lowerBound: Number.NaN,
        upperBound: Number.NaN,
      };
    }

    const mean = values.reduce((acc, v) => acc + v, 0) / values.length;
    const variance =
      values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / Math.max(values.length - 1, 1);
    const expectedVariance = 1 / 12;
    const degreesFreedom = values.length - 1;
    const chiSquare = (degreesFreedom * variance) / expectedVariance;

    // Aproximación normal a chi-cuadrado para un intervalo del 95%
    const margin = 1.96 * Math.sqrt(2 * degreesFreedom);
    const lowerBound = degreesFreedom - margin;
    const upperBound = degreesFreedom + margin;
    const passed = chiSquare >= lowerBound && chiSquare <= upperBound;

    return { passed, chiSquare, lowerBound, upperBound };
  }

  validateSequence(data) {
    const values = data.map((item) => item.normalized);
    const uniform = this.performUniformityTest(values);
    const independent = this.performIndependenceTest(values);
    const mean = this.performMeanTest(values);
    const variance = this.performVarianceTest(values);
    return {
      isValid: uniform.passed && independent.passed && mean.passed && variance.passed,
      uniform,
      independent,
      mean,
      variance,
    };
  }

  renderDataFlow(params) {
    const generator = new LCGGenerator(params.multiplier, params.increment, params.modulus, params.seed);
    const data = generator.generateNormalized(params.count);
    this.displayResults(data);
    this.plot.plot(data);

    const validation = this.validateSequence(data);
    this.updateValidationUI(validation);
  }

  handleSubmit(event) {
    event.preventDefault();
    this.errorMessage.textContent = '';

    try {
      const rawValues = this.getInputValues();
      const { seed, multiplier, increment, count, modulus } = this.validateInputs(rawValues);

      this.lastParams = { seed, multiplier, increment, count, modulus };
      this.renderDataFlow(this.lastParams);
    } catch (error) {
      if (error.message === 'Generación cancelada por el usuario.') return;
      this.errorMessage.textContent = error.message;
      this.resultsContainer.innerHTML = '';
      this.plot.clear();
      this.resetValidationUI();
    }
  }

  handleReset() {
    this.form.reset();
    // Defaults (puedes ajustarlos)
    this.form.seed.value = '1';
    this.form.multiplier.value = '5';
    this.form.increment.value = '3';
    this.form.count.value = '100';
    // Recalcular y mostrar m
    this.form.modulus.value = String(nextPow2(Number(this.form.count.value)));
    this.errorMessage.textContent = '';
    this.resultsContainer.innerHTML = '';
    this.plot.clear();
    this.lastParams = null;
    this.resetValidationUI();
  }

  handleRetry() {
    if (!this.lastParams) return;
    const newSeed = Math.floor(Math.random() * this.lastParams.modulus);
    this.form.seed.value = String(newSeed);
    this.lastParams = { ...this.lastParams, seed: newSeed };
    this.renderDataFlow(this.lastParams);
  }
}


window.addEventListener('DOMContentLoaded', () => {
  new App();
});
