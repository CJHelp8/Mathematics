import { Difficulty, MathQuestion, MentalDifficulty, SubMode } from '../types/game';

function randInt(min: number, max: number, rng: () => number = Math.random): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

function randNonZero(min: number, max: number, rng: () => number = Math.random): number {
  let v = 0;
  while (v === 0) {
    v = randInt(min, max, rng);
  }
  return v;
}

function pickRandom<T>(items: T[], rng: () => number = Math.random): T {
  return items[Math.floor(rng() * items.length)];
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function formatSigned(n: number): string {
  return n < 0 ? `(${n})` : String(n);
}

function formatLinearTerm(coeff: number, variable: string, isFirst: boolean): string {
  if (coeff === 0) return '';
  const abs = Math.abs(coeff);
  const sign = coeff < 0 ? (isFirst ? '-' : ' - ') : isFirst ? '' : ' + ';
  const coefStr = abs === 1 ? '' : String(abs);
  return `${sign}${coefStr}${variable}`;
}

function formatConstTerm(val: number): string {
  if (val === 0) return '';
  return val > 0 ? ` + ${val}` : ` - ${Math.abs(val)}`;
}

function buildArithmeticExplanation(
  a: number,
  op: '+' | '-' | '×' | '÷',
  b: number,
  ans: number
): { learningTip: string; explanationSteps: string[] } {
  if (op === '+') {
    const tensB = Math.floor(b / 10) * 10;
    const onesB = b % 10;
    const steps =
      b >= 12 && onesB > 0
        ? [
            `Decomponha ${b} em ${tensB} + ${onesB}.`,
            `Some primeiro a parte maior: ${a} + ${tensB} = ${a + tensB}.`,
            `Adicione o restante: ${a + tensB} + ${onesB} = ${ans}.`,
          ]
        : [`Some diretamente os termos: ${a} + ${b} = ${ans}.`];
    return {
      learningTip: 'Decompor números em dezenas e unidades facilita a soma mental.',
      explanationSteps: steps,
    };
  }

  if (op === '-') {
    if (ans < 0) {
      return {
        learningTip: 'Quando o número subtraído é maior, inverta a diferença e aplique o sinal negativo.',
        explanationSteps: [
          `Como ${b} > ${a}, o resultado será negativo.`,
          `Calcule a diferença positiva: ${b} - ${a} = ${Math.abs(ans)}.`,
          `Aplique o sinal negativo: ${a} - ${b} = ${ans}.`,
        ],
      };
    }
    const tensB = Math.floor(b / 10) * 10;
    const onesB = b % 10;
    const steps =
      b >= 12 && onesB > 0
        ? [
            `Decomponha ${b} em ${tensB} + ${onesB}.`,
            `Subtraia primeiro ${tensB}: ${a} - ${tensB} = ${a - tensB}.`,
            `Subtraia ${onesB} para fechar: ${a - tensB} - ${onesB} = ${ans}.`,
          ]
        : [`Subtraia os valores: ${a} - ${b} = ${ans}.`];
    return {
      learningTip: 'Subtrair por etapas (dezenas e unidades) reduz erros de empréstimo.',
      explanationSteps: steps,
    };
  }

  if (op === '×') {
    if (b >= 11) {
      const tensB = Math.floor(b / 10) * 10;
      const onesB = b % 10;
      return {
        learningTip: 'Use a propriedade distributiva para quebrar multiplicações grandes em partes fáceis.',
        explanationSteps: [
          `Quebre ${b} em ${tensB} + ${onesB}.`,
          `Multiplique por partes: ${a} × ${tensB} = ${a * tensB} e ${a} × ${onesB} = ${a * onesB}.`,
          `Some os resultados parciais: ${a * tensB} + ${a * onesB} = ${ans}.`,
        ],
      };
    }
    return {
      learningTip: 'Multiplicação é a soma repetida ou aplicação direta da tabuada.',
      explanationSteps: [`Calcule o produto direto: ${a} × ${b} = ${ans}.`],
    };
  }

  // Division
  return {
    learningTip: 'Toda divisão exata pode ser conferida pela operação inversa (multiplicação).',
    explanationSteps: [
      `Pergunte-se qual número multiplicado por ${b} resulta em ${a}.`,
      `Como ${b} × ${ans} = ${a}, temos ${a} ÷ ${b} = ${ans}.`,
    ],
  };
}

function generateBasicoImpossivel(): MathQuestion {
  const variant = Math.random();

  if (variant < 0.28) {
    // Direct large exact square root
    const root = randInt(14, 48);
    const sq = root * root;
    const decade = Math.floor(root / 10) * 10;
    return {
      id: makeId(),
      prompt: `√${sq} = ?`,
      helperLabel: 'Calcule a raiz quadrada exata',
      kind: 'single',
      expectedValues: [root],
      formattedAnswer: String(root),
      eloPenaltyOnWrong: 2,
      learningTip: 'Estime a dezena pelos quadrados de múltiplos de 10 e confira pelo último dígito.',
      explanationSteps: [
        `Compare com dezenas próximas: ${decade}² = ${decade * decade} e ${decade + 10}² = ${(decade + 10) * (decade + 10)}.`,
        `O último dígito de ${sq} é ${sq % 10}, indicando terminação compatível com ${root}.`,
        `Conferindo: ${root} × ${root} = ${sq}, portanto √${sq} = ${root}.`,
      ],
    };
  }

  if (variant < 0.56) {
    // Sum or difference of two exact square roots
    const r1 = randInt(8, 32);
    const r2 = randInt(6, 26);
    const isAdd = Math.random() > 0.4;
    const ans = isAdd ? r1 + r2 : r1 - r2;
    const op = isAdd ? '+' : '-';
    return {
      id: makeId(),
      prompt: `√${r1 * r1} ${op} √${r2 * r2} = ?`,
      helperLabel: 'Calcule a expressão com raízes quadradas',
      kind: 'single',
      expectedValues: [ans],
      formattedAnswer: String(ans),
      eloPenaltyOnWrong: 2,
      learningTip: 'Nunca some ou subtraia dentro das raízes separadas — extraia cada raiz primeiro.',
      explanationSteps: [
        `Extraia cada raiz quadrada individualmente: √${r1 * r1} = ${r1} e √${r2 * r2} = ${r2}.`,
        `Agora execute a operação entre os resultados: ${r1} ${op} ${r2} = ${ans}.`,
      ],
    };
  }

  if (variant < 0.78) {
    // Mixed product or division with square root
    const r = randInt(9, 24);
    const k = randInt(4, 18);
    if (Math.random() > 0.4) {
      const ans = r * k;
      return {
        id: makeId(),
        prompt: `√${r * r} × ${k} = ?`,
        helperLabel: 'Calcule o produto envolvendo raiz quadrada',
        kind: 'single',
        expectedValues: [ans],
        formattedAnswer: String(ans),
        eloPenaltyOnWrong: 2,
        learningTip: 'Resolva a raiz quadrada antes de realizar a multiplicação.',
        explanationSteps: [
          `Calcule a raiz primeiro: √${r * r} = ${r}.`,
          `Multiplique pelo fator restante: ${r} × ${k} = ${ans}.`,
        ],
      };
    }
    const extra = randInt(15, 95);
    const addFirst = Math.random() > 0.5;
    const prod = r * k;
    const opStr = addFirst ? '+' : '-';
    const ans = addFirst ? prod + extra : prod - extra;
    return {
      id: makeId(),
      prompt: `√${r * r} × ${k} ${opStr} ${extra} = ?`,
      helperLabel: 'Resolva multiplicação e raiz quadrada primeiro',
      kind: 'single',
      expectedValues: [ans],
      formattedAnswer: String(ans),
      eloPenaltyOnWrong: 2,
      learningTip: 'Precedência: raízes e multiplicações vêm sempre antes de somas e subtrações.',
      explanationSteps: [
        `Extraia a raiz quadrada: √${r * r} = ${r}.`,
        `Faça a multiplicação antes da ${addFirst ? 'soma' : 'subtração'}: ${r} × ${k} = ${prod}.`,
        `Finalize a expressão: ${prod} ${opStr} ${extra} = ${ans}.`,
      ],
    };
  }

  // Extreme four-operation arithmetic
  const op = pickRandom(['+', '-', '×', '÷'] as const);
  let a = 0;
  let b = 0;
  let ans = 0;

  if (op === '+') {
    a = randInt(450, 2450);
    b = randInt(450, 2450);
    ans = a + b;
  } else if (op === '-') {
    a = randInt(320, 1800);
    b = randInt(500, 2400);
    ans = a - b;
  } else if (op === '×') {
    a = randInt(23, 68);
    b = randInt(17, 49);
    ans = a * b;
  } else {
    b = randInt(12, 39);
    ans = randInt(14, 52);
    a = b * ans;
  }

  const guide = buildArithmeticExplanation(a, op, b, ans);
  return {
    id: makeId(),
    prompt: `${a} ${op} ${b} = ?`,
    helperLabel: 'Digite o resultado numérico',
    kind: 'single',
    expectedValues: [ans],
    formattedAnswer: String(ans),
    eloPenaltyOnWrong: 2,
    learningTip: guide.learningTip,
    explanationSteps: guide.explanationSteps,
  };
}

export function generateBasicoQuestion(difficulty: Difficulty): MathQuestion {
  if (difficulty === 'impossivel') {
    return generateBasicoImpossivel();
  }

  const op = pickRandom(['+', '-', '×', '÷'] as const);
  let a = 0;
  let b = 0;
  let ans = 0;

  if (difficulty === 'facil') {
    if (op === '+') {
      a = randInt(4, 45);
      b = randInt(4, 45);
      ans = a + b;
    } else if (op === '-') {
      a = randInt(12, 60);
      b = randInt(3, a);
      ans = a - b;
    } else if (op === '×') {
      a = randInt(2, 12);
      b = randInt(2, 12);
      ans = a * b;
    } else {
      b = randInt(2, 12);
      ans = randInt(2, 12);
      a = b * ans;
    }
  } else if (difficulty === 'normal') {
    if (op === '+') {
      a = randInt(25, 190);
      b = randInt(25, 190);
      ans = a + b;
    } else if (op === '-') {
      a = randInt(45, 220);
      b = randInt(15, a + 15);
      ans = a - b;
    } else if (op === '×') {
      a = randInt(6, 24);
      b = randInt(4, 16);
      ans = a * b;
    } else {
      b = randInt(4, 18);
      ans = randInt(4, 24);
      a = b * ans;
    }
  } else {
    // Dificil
    if (op === '+') {
      a = randInt(120, 850);
      b = randInt(120, 850);
      ans = a + b;
    } else if (op === '-') {
      a = randInt(100, 750);
      b = randInt(150, 820);
      ans = a - b;
    } else if (op === '×') {
      a = randInt(12, 48);
      b = randInt(11, 29);
      ans = a * b;
    } else {
      b = randInt(7, 29);
      ans = randInt(8, 36);
      a = b * ans;
    }
  }

  const guide = buildArithmeticExplanation(a, op, b, ans);
  return {
    id: makeId(),
    prompt: `${a} ${op} ${b} = ?`,
    helperLabel: 'Digite o resultado numérico',
    kind: 'single',
    expectedValues: [ans],
    formattedAnswer: String(ans),
    eloPenaltyOnWrong: difficulty === 'dificil' ? 2 : 1,
    learningTip: guide.learningTip,
    explanationSteps: guide.explanationSteps,
  };
}

export function generateMentalQuestion(
  difficulty: Difficulty,
  rng: () => number = Math.random,
  customId?: string
): MathQuestion {
  const op = pickRandom(['+', '-', '×'] as const, rng);
  let a = 0;
  let b = 0;
  let ans = 0;
  let penalty = 1;

  if (difficulty === 'facil') {
    if (op === '+') {
      a = randInt(3, 30, rng);
      b = randInt(3, 30, rng);
      ans = a + b;
    } else if (op === '-') {
      a = randInt(12, 45, rng);
      b = randInt(2, a - 1, rng);
      ans = a - b;
    } else {
      a = randInt(2, 9, rng);
      b = randInt(2, 9, rng);
      ans = a * b;
    }
    penalty = 1;
  } else if (difficulty === 'normal') {
    if (op === '+') {
      a = randInt(14, 75, rng);
      b = randInt(14, 75, rng);
      ans = a + b;
      penalty = a + b > 100 ? 2 : 1;
    } else if (op === '-') {
      a = randInt(25, 95, rng);
      b = randInt(8, a - 2, rng);
      ans = a - b;
      penalty = 1;
    } else {
      a = randInt(4, 14, rng);
      b = randInt(3, 12, rng);
      ans = a * b;
      penalty = a > 9 && b > 9 ? 2 : 1;
    }
  } else {
    // Dificil
    if (op === '+') {
      a = randInt(35, 180, rng);
      b = randInt(35, 180, rng);
      ans = a + b;
      penalty = 2;
    } else if (op === '-') {
      a = randInt(40, 190, rng);
      b = randInt(15, a + 25, rng);
      ans = a - b;
      penalty = 2;
    } else {
      a = randInt(7, 19, rng);
      b = randInt(6, 15, rng);
      ans = a * b;
      penalty = 2;
    }
  }

  const guide = buildArithmeticExplanation(a, op, b, ans);
  return {
    id: customId ?? makeId(),
    prompt: `${a} ${op} ${b} = ?`,
    helperLabel: 'Cálculo rápido · +1s por acerto',
    kind: 'single',
    expectedValues: [ans],
    formattedAnswer: String(ans),
    eloPenaltyOnWrong: penalty,
    learningTip: guide.learningTip,
    explanationSteps: guide.explanationSteps,
  };
}

export function generateSeededMentalSequence(
  difficulty: MentalDifficulty,
  seed: number,
  count = 10
): MathQuestion[] {
  const rng = mulberry32(seed);
  const questions: MathQuestion[] = [];
  for (let i = 0; i < count; i += 1) {
    questions.push(generateMentalQuestion(difficulty, rng, `ch-${seed}-${i}`));
  }
  return questions;
}

function generateLinearOneVar(hardMode = false): MathQuestion {
  const x = hardMode ? randNonZero(-12, 15) : randNonZero(-8, 12);
  const a = hardMode ? randNonZero(-8, 9) : randInt(2, 8);
  const c = hardMode ? randNonZero(-18, 18) : randInt(-12, 15);
  const useBothSides = hardMode || Math.random() > 0.55;

  if (!useBothSides) {
    const rhs = a * x + c;
    const left = `${formatLinearTerm(a, 'x', true)}${formatConstTerm(c)}`;
    const isolatedRhs = rhs - c;
    const steps: string[] = [];
    if (c !== 0) {
      steps.push(
        `Passe ${formatSigned(c)} para o outro lado invertendo o sinal: ${a}x = ${rhs} ${c > 0 ? `- ${c}` : `+ ${Math.abs(c)}`} = ${isolatedRhs}.`
      );
    } else {
      steps.push(`A equação já está na forma ${a}x = ${isolatedRhs}.`);
    }
    steps.push(`Divida ambos os lados por ${a}: x = ${isolatedRhs} ÷ ${formatSigned(a)} = ${x}.`);

    return {
      id: makeId(),
      prompt: `${left} = ${rhs}`,
      helperLabel: 'Encontre o valor de x',
      kind: 'single',
      expectedValues: [x],
      formattedAnswer: `x = ${x}`,
      eloPenaltyOnWrong: 1,
      learningTip: 'Isole os termos com x de um lado e os números do outro invertendo os sinais ao mudar de lado.',
      explanationSteps: steps,
    };
  }

  let d = randNonZero(-5, 6);
  while (d === a) {
    d = randNonZero(-5, 6);
  }
  const e = a * x + c - d * x;
  const left = `${formatLinearTerm(a, 'x', true)}${formatConstTerm(c)}`;
  const right = `${formatLinearTerm(d, 'x', true)}${formatConstTerm(e)}`;
  const diffCoef = a - d;
  const diffConst = e - c;

  return {
    id: makeId(),
    prompt: `${left} = ${right}`,
    helperLabel: 'Encontre o valor de x',
    kind: 'single',
    expectedValues: [x],
    formattedAnswer: `x = ${x}`,
    eloPenaltyOnWrong: 1,
    learningTip: 'Agrupe todas as incógnitas no mesmo membro e simplifique antes de dividir.',
    explanationSteps: [
      `Agrupe os termos com x à esquerda e os termos constantes à direita: (${a} - ${formatSigned(d)})x = ${e} - ${formatSigned(c)}.`,
      `Simplifique os dois lados: ${diffCoef}x = ${diffConst}.`,
      `Divida por ${diffCoef}: x = ${diffConst} ÷ ${formatSigned(diffCoef)} = ${x}.`,
    ],
  };
}

function generateLinearSystem2x2(hardMode = false): MathQuestion {
  const range = hardMode ? 9 : 6;
  const x = randNonZero(-range, range);
  const y = randNonZero(-range, range);

  let a1 = randNonZero(hardMode ? -5 : 1, 5);
  let b1 = randNonZero(-4, 4);
  let a2 = randNonZero(-4, 5);
  let b2 = randNonZero(-5, 5);

  while (a1 * b2 - a2 * b1 === 0) {
    a2 = randNonZero(-4, 5);
    b2 = randNonZero(-5, 5);
  }

  const c1 = a1 * x + b1 * y;
  const c2 = a2 * x + b2 * y;

  const eq1 = `${formatLinearTerm(a1, 'x', true)}${formatLinearTerm(b1, 'y', false)} = ${c1}`;
  const eq2 = `${formatLinearTerm(a2, 'x', true)}${formatLinearTerm(b2, 'y', false)} = ${c2}`;
  const det = a1 * b2 - a2 * b1;
  const numX = c1 * b2 - c2 * b1;

  return {
    id: makeId(),
    prompt: eq1,
    secondaryPrompt: eq2,
    helperLabel: 'Resolva o sistema para (x, y)',
    kind: 'system_xy',
    expectedValues: [x, y],
    formattedAnswer: `x = ${x}, y = ${y}`,
    eloPenaltyOnWrong: 2,
    learningTip: 'Elimine uma variável multiplicando as equações e depois substitua o valor obtido na outra.',
    explanationSteps: [
      `Elimine y combinando (${b2})×(1ª eq.) - (${b1})×(2ª eq.): ${det}x = ${numX}.`,
      `Divida para achar x: x = ${numX} ÷ ${formatSigned(det)} = ${x}.`,
      `Substitua x = ${x} na 1ª equação (${a1}·${formatSigned(x)} + ${formatSigned(b1)}y = ${c1}) e isole y: y = ${y}.`,
    ],
  };
}

function generateQuadraticOneVar(): MathQuestion {
  const r1 = randInt(-7, 8);
  let r2 = randInt(-7, 8);
  while (r2 === r1) {
    r2 = randInt(-7, 8);
  }

  const a = Math.random() > 0.7 ? 2 : 1;
  const b = -a * (r1 + r2);
  const c = a * r1 * r2;

  const termA = a === 1 ? 'x²' : `${a}x²`;
  const termB = formatLinearTerm(b, 'x', false);
  const termC = formatConstTerm(c);

  const sorted = [r1, r2].sort((m, n) => m - n);
  const delta = b * b - 4 * a * c;
  const sqrtDelta = Math.round(Math.sqrt(delta));

  return {
    id: makeId(),
    prompt: `${termA}${termB}${termC} = 0`,
    helperLabel: 'Informe as duas raízes (x₁ e x₂)',
    kind: 'quadratic_roots',
    expectedValues: sorted,
    formattedAnswer: `x₁ = ${sorted[0]}, x₂ = ${sorted[1]}`,
    eloPenaltyOnWrong: 2,
    learningTip: 'Identifique a, b e c para aplicar Bhaskara (ou Soma = -b/a e Produto = c/a quando a = 1).',
    explanationSteps: [
      `Coeficientes: a = ${a}, b = ${b}, c = ${c}.`,
      `Calcule o discriminante: Δ = (${b})² - 4·${a}·${formatSigned(c)} = ${delta} (√Δ = ${sqrtDelta}).`,
      `Aplique Bhaskara: x = (${-b} ± ${sqrtDelta}) / ${2 * a} ⇒ x₁ = ${sorted[0]} e x₂ = ${sorted[1]}.`,
    ],
  };
}

function generateValidNonlinearSystem(): MathQuestion {
  // Unique solution system: x + y = S and x² - y² = D (with S != 0 => x - y = D / S)
  const x = randNonZero(-7, 8);
  let y = randNonZero(-7, 8);
  while (x + y === 0 || x === y) {
    y = randNonZero(-7, 8);
  }

  const s = x + y;
  const d = x * x - y * y;
  const diff = x - y;

  return {
    id: makeId(),
    prompt: `x + y = ${s}`,
    secondaryPrompt: `x² - y² = ${d}`,
    helperLabel: 'Sistema válido · encontre (x, y)',
    kind: 'system_xy',
    expectedValues: [x, y],
    formattedAnswer: `x = ${x}, y = ${y}`,
    eloPenaltyOnWrong: 2,
    learningTip: 'Use o produto notável da diferença de quadrados: x² - y² = (x + y)(x - y).',
    explanationSteps: [
      `Fatore a 2ª equação: (x + y)(x - y) = ${d}.`,
      `Substitua x + y = ${s}: ${formatSigned(s)}·(x - y) = ${d} ⇒ x - y = ${diff}.`,
      `Some x + y = ${s} com x - y = ${diff}: 2x = ${s + diff} ⇒ x = ${x} e, portanto, y = ${y}.`,
    ],
  };
}

function generateRadicalLinearEquation(): MathQuestion {
  // √(ax + b) = c  or  √(ax + b) + k = c + k  with c > 0 and unique integer solution x
  const a = randNonZero(-6, 7);
  const x = randNonZero(-12, 16);
  const c = randInt(3, 16);
  const b = c * c - a * x;
  const inside = `${formatLinearTerm(a, 'x', true)}${formatConstTerm(b)}`;
  const cSq = c * c;

  if (Math.random() > 0.5) {
    const shift = randNonZero(-9, 12);
    const rhs = c + shift;
    return {
      id: makeId(),
      prompt: `√(${inside})${formatConstTerm(shift)} = ${rhs}`,
      helperLabel: 'Equação irracional · encontre o valor de x',
      kind: 'single',
      expectedValues: [x],
      formattedAnswer: `x = ${x}`,
      eloPenaltyOnWrong: 2,
      learningTip: 'Isole a raiz quadrada de um lado antes de elevar ambos os membros ao quadrado.',
      explanationSteps: [
        `Isole a raiz passando ${formatSigned(shift)}: √(${inside}) = ${rhs} ${shift > 0 ? `- ${shift}` : `+ ${Math.abs(shift)}`} = ${c}.`,
        `Eleve ambos os lados ao quadrado: ${inside} = ${c}² = ${cSq}.`,
        `Resolva a equação linear: ${a}x = ${cSq - b} ⇒ x = ${x}.`,
      ],
    };
  }

  return {
    id: makeId(),
    prompt: `√(${inside}) = ${c}`,
    helperLabel: 'Equação irracional · encontre o valor de x',
    kind: 'single',
    expectedValues: [x],
    formattedAnswer: `x = ${x}`,
    eloPenaltyOnWrong: 2,
    learningTip: 'Com a raiz isolada e resultado positivo, eleve ambos os lados ao quadrado para eliminar o radical.',
    explanationSteps: [
      `Eleve os dois lados ao quadrado: ${inside} = ${c}² = ${cSq}.`,
      `Isole x: ${a}x = ${cSq - b}.`,
      `Divida por ${a}: x = ${x} (conferindo: ${inside} = ${cSq} ≥ 0).`,
    ],
  };
}

function generateSquareRootQuadratic(): MathQuestion {
  // Either a(x - h)^2 = a*k^2  or  ax^2 - c = 0  solved via square root (±√)
  if (Math.random() > 0.45) {
    const h = randNonZero(-8, 8);
    const k = randInt(3, 14);
    const r1 = h - k;
    const r2 = h + k;
    const sorted = [r1, r2].sort((m, n) => m - n);
    const signH = h > 0 ? `- ${h}` : `+ ${Math.abs(h)}`;
    return {
      id: makeId(),
      prompt: `(x ${signH})² = ${k * k}`,
      helperLabel: 'Extraia a raiz quadrada · informe x₁ e x₂',
      kind: 'quadratic_roots',
      expectedValues: sorted,
      formattedAnswer: `x₁ = ${sorted[0]}, x₂ = ${sorted[1]}`,
      eloPenaltyOnWrong: 2,
      learningTip: 'Ao extrair raiz quadrada de ambos os lados de uma potência par, lembre-se dos dois sinais (±).',
      explanationSteps: [
        `Extraia a raiz quadrada dos dois lados: x ${signH} = ±√${k * k} = ±${k}.`,
        `Caso negativo: x ${signH} = -${k} ⇒ x = ${r1}.`,
        `Caso positivo: x ${signH} = +${k} ⇒ x = ${r2}. Logo x₁ = ${sorted[0]}, x₂ = ${sorted[1]}.`,
      ],
    };
  }

  const a = randInt(2, 5);
  const r = randInt(3, 15);
  const c = a * r * r;
  return {
    id: makeId(),
    prompt: `${a}x² - ${c} = 0`,
    helperLabel: 'Extraia a raiz quadrada · informe x₁ e x₂',
    kind: 'quadratic_roots',
    expectedValues: [-r, r],
    formattedAnswer: `x₁ = ${-r}, x₂ = ${r}`,
    eloPenaltyOnWrong: 2,
    learningTip: 'Em equações do 2º grau incompletas (sem termo x), isole x² e extraia ±√.',
    explanationSteps: [
      `Isole x²: ${a}x² = ${c} ⇒ x² = ${c} ÷ ${a} = ${r * r}.`,
      `Extraia a raiz quadrada considerando positivo e negativo: x = ±√${r * r} = ±${r}.`,
      `Portanto, x₁ = -${r} e x₂ = ${r}.`,
    ],
  };
}

function generateRadicalSystem2x2(): MathQuestion {
  // Unique solution system for x >= 0, y >= 0:
  // √x + √y = a + b  and  x - y = a² - b²  => √x - √y = a - b => (x, y) = (a², b²)
  const a = randInt(2, 12);
  let b = randInt(2, 12);
  while (b === a) {
    b = randInt(2, 12);
  }
  const x = a * a;
  const y = b * b;

  return {
    id: makeId(),
    prompt: `√x + √y = ${a + b}`,
    secondaryPrompt: `x - y = ${x - y}`,
    helperLabel: 'Sistema com raízes · encontre (x, y)',
    kind: 'system_xy',
    expectedValues: [x, y],
    formattedAnswer: `x = ${x}, y = ${y}`,
    eloPenaltyOnWrong: 2,
    learningTip: 'Escreva x - y como diferença de quadrados: (√x + √y)(√x - √y).',
    explanationSteps: [
      `Fatore x - y = (√x + √y)(√x - √y) = ${x - y}.`,
      `Dividindo por √x + √y = ${a + b}, obtemos √x - √y = ${a - b}.`,
      `Somando as equações: 2√x = ${2 * a} ⇒ √x = ${a} (x = ${x}) e √y = ${b} (y = ${y}).`,
    ],
  };
}

function generateHardQuadraticOneVar(): MathQuestion {
  const r1 = randNonZero(-10, 10);
  let r2 = randNonZero(-10, 10);
  while (r2 === r1) {
    r2 = randNonZero(-10, 10);
  }

  const a = pickRandom([2, 3, 4]);
  const b = -a * (r1 + r2);
  const c = a * r1 * r2;
  const termB = formatLinearTerm(b, 'x', false);
  const termC = formatConstTerm(c);
  const sorted = [r1, r2].sort((m, n) => m - n);
  const delta = b * b - 4 * a * c;
  const sqrtDelta = Math.round(Math.sqrt(delta));

  return {
    id: makeId(),
    prompt: `${a}x²${termB}${termC} = 0`,
    helperLabel: 'Equação de 2º grau · informe x₁ e x₂',
    kind: 'quadratic_roots',
    expectedValues: sorted,
    formattedAnswer: `x₁ = ${sorted[0]}, x₂ = ${sorted[1]}`,
    eloPenaltyOnWrong: 2,
    learningTip: 'Calcule Δ = b² - 4ac com atenção ao sinal de b e divida por 2a no final.',
    explanationSteps: [
      `Coeficientes: a = ${a}, b = ${b}, c = ${c}.`,
      `Discriminante: Δ = (${b})² - 4·${a}·${formatSigned(c)} = ${delta} ⇒ √Δ = ${sqrtDelta}.`,
      `Bhaskara: x = (${-b} ± ${sqrtDelta}) / ${2 * a} ⇒ x₁ = ${sorted[0]} e x₂ = ${sorted[1]}.`,
    ],
  };
}

export function generateEquacaoQuestion(difficulty: Difficulty): MathQuestion {
  if (difficulty === 'facil') {
    return generateLinearOneVar(false);
  }
  if (difficulty === 'normal') {
    return generateLinearSystem2x2(false);
  }
  if (difficulty === 'impossivel') {
    const roll = Math.random();
    if (roll < 0.35) return generateRadicalLinearEquation();
    if (roll < 0.62) return generateSquareRootQuadratic();
    if (roll < 0.82) return generateRadicalSystem2x2();
    return generateHardQuadraticOneVar();
  }
  // Dificil: mix of 1st degree (1 or 2 vars) and 2nd degree (1 or 2 vars valid systems)
  const roll = Math.random();
  if (roll < 0.45) return generateQuadraticOneVar();
  if (roll < 0.75) return generateValidNonlinearSystem();
  if (roll < 0.9) return generateLinearSystem2x2(true);
  return generateLinearOneVar(true);
}

export function generateQuestion(subMode: SubMode, difficulty: Difficulty): MathQuestion {
  if (subMode === 'basico') return generateBasicoQuestion(difficulty);
  if (subMode === 'mental') return generateMentalQuestion(difficulty);
  return generateEquacaoQuestion(difficulty);
}

/**
 * Parses numeric expressions like "-4", "+3", "3,5", "6/2", "x = -4"
 */
export function parseMathToken(raw: string): number | null {
  const cleaned = raw
    .trim()
    .replace(/^[xy]\s*[₁₂12]?\s*=\s*/i, '')
    .replace(',', '.')
    .replace(/\s+/g, '');

  if (!cleaned) return null;

  // Support simple fraction a/b
  const fracMatch = cleaned.match(/^([+-]?\d+(?:\.\d+)?)\/([+-]?\d+(?:\.\d+)?)$/);
  if (fracMatch) {
    const num = Number(fracMatch[1]);
    const den = Number(fracMatch[2]);
    if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) return null;
    return num / den;
  }

  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(cleaned)) {
    return null;
  }

  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function nearlyEqual(a: number, b: number): boolean {
  return Math.abs(a - b) < 1e-6;
}

export function validateMathAnswer(
  question: MathQuestion,
  primaryInput: string,
  secondaryInput = ''
): boolean {
  if (question.kind === 'single') {
    const val = parseMathToken(primaryInput);
    if (val === null) return false;
    return nearlyEqual(val, question.expectedValues[0]);
  }

  let v1 = parseMathToken(primaryInput);
  let v2 = parseMathToken(secondaryInput);

  // Also allow entering both in the first input separated by comma/semicolon/space: e.g. "(3, -2)" or "3, -2"
  if (v1 === null || v2 === null) {
    const stripped = primaryInput.trim().replace(/^[({\[]|[)}\]]$/g, '');
    const parts = stripped.split(/[;,]/).map((p) => p.trim()).filter(Boolean);
    if (parts.length === 2) {
      v1 = parseMathToken(parts[0]);
      v2 = parseMathToken(parts[1]);
    }
  }

  if (v1 === null || v2 === null) return false;

  if (question.kind === 'system_xy') {
    return nearlyEqual(v1, question.expectedValues[0]) && nearlyEqual(v2, question.expectedValues[1]);
  }

  // quadratic_roots: accept roots in any order
  const [r1, r2] = question.expectedValues;
  return (
    (nearlyEqual(v1, r1) && nearlyEqual(v2, r2)) ||
    (nearlyEqual(v1, r2) && nearlyEqual(v2, r1))
  );
}
