import { compile, parse } from 'mathjs'

/**
 * Validates if the formula is syntactically correct and only uses allowed variables/functions.
 * @param {string} formula
 * @param {object} options
 * @param {object} options.allowedVariables - Map of allowed variable names
 * @returns {null|string} Error message or null if valid
 */
export function validateFormula(formula, { allowedVariables } = {}) {
  try {
    const node = parse(formula)
    // Optional: Traverse node to check for forbidden functions if needed
    // For now, we rely on mathjs's own validation and scope limitation during evaluation
    const symbols = new Set()
    node.traverse(function (node, path, parent) {
      if (node.isSymbolNode) {
        symbols.add(node.name)
      }
    })
    
    // Check if symbols are allowed (if strict mode is needed)
    // For this research tool, we might be lenient, but we should check against data columns
    if (allowedVariables) {
      for (const symbol of symbols) {
         // Mathjs constants or functions
         if (['pi', 'e', 'sqrt', 'abs', 'min', 'max', 'mean', 'sum', 'std', 'log', 'log10', 'exp', 'sin', 'cos', 'tan'].includes(symbol)) continue
         if (!allowedVariables[symbol]) {
           return `Unknown variable: ${symbol}`
         }
      }
    }
    return null
  } catch (err) {
    return err.message
  }
}

/**
 * Builds an evaluator function for the given formula.
 * @param {string} formula
 * @returns {function(object): number}
 */
export function buildFormulaEvaluator(formula) {
  try {
    const code = compile(formula)
    return (scope) => {
      try {
        return code.evaluate(scope)
      } catch (e) {
        throw e // Propagate error instead of returning NaN
      }
    }
  } catch (e) {
    throw new Error(`Formula compilation failed: ${e.message}`)
  }
}

/**
 * Converts a mathjs formula to LaTeX for display
 * @param {string} formula 
 * @returns {string} LaTeX string
 */
export function toTex(formula) {
  try {
    const node = parse(formula)
    return node.toTex()
  } catch (e) {
    return ''
  }
}

export function evaluatePoints(points, formula) {
  let evaluator
  try {
    evaluator = buildFormulaEvaluator(formula)
  } catch (e) {
    return { points: points.map(p => ({ ...p, value: null })), errors: [{ message: e.message }] }
  }

  const errors = []
  const resultPoints = points.map((p) => {
    // Construct scope from data
    const scope = { ...p.data }
    
    let value = null
    try {
      const v = evaluator(scope)
      value = Number.isFinite(v) ? v : null
    } catch (e) {
      // Evaluation error for this point
    }

    if (value === null) {
      errors.push({ id: p?.id, message: 'Invalid result' })
    }
    return { ...p, value }
  })

  return { points: resultPoints, errors }
}
