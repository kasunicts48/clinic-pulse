/**
 * Pure clinical safety matching helpers (FR-5.5).
 * Framework-agnostic — safe to unit-test without React.
 */

export type ClinicalSafetySeverity = 'allergy' | 'condition' | 'caution'

export type ClinicalSafetyFactorType = 'allergy' | 'chronicCondition'

export type MedicineSafetyInput = {
  id: string
  medicineName: string
  genericName?: string
  strength?: string
}

export type ClinicalSafetyPatientInput = {
  allergies: string[]
  chronicConditions: string[]
  age?: number
  gender?: 'MALE' | 'FEMALE' | 'OTHER'
}

export type ClinicalSafetyAlert = {
  id: string
  severity: ClinicalSafetySeverity
  factorType: ClinicalSafetyFactorType
  matchedPatientFactor: string
  drugNames: string[]
  medicineIds: string[]
  reason: string
}

type TherapeuticClass =
  | 'penicillin'
  | 'nsaid'
  | 'sulfa'
  | 'beta_blocker'
  | 'corticosteroid'
  | 'metformin'
  | 'aspirin'
  | 'ace_arb'
  | 'statin'

type ClassRule = {
  className: TherapeuticClass
  tokens: string[]
}

const CLASS_RULES: ClassRule[] = [
  {
    className: 'penicillin',
    tokens: [
      'penicillin',
      'amoxicillin',
      'amoxil',
      'ampicillin',
      'augmentin',
      'co-amoxiclav',
      'clavulanate',
      'flucloxacillin',
      'cloxacillin',
    ],
  },
  {
    className: 'nsaid',
    tokens: [
      'nsaid',
      'diclofenac',
      'ibuprofen',
      'mefenamic',
      'naproxen',
      'celecoxib',
      'etoricoxib',
      'ketorolac',
      'aspirin',
      'acetylsalicylic',
    ],
  },
  {
    className: 'sulfa',
    tokens: [
      'sulfa',
      'sulfonamide',
      'sulfamethoxazole',
      'co-trimoxazole',
      'cotrimoxazole',
      'bactrim',
      'septrin',
      'sulfadiazine',
    ],
  },
  {
    className: 'beta_blocker',
    tokens: ['atenolol', 'propranolol', 'metoprolol', 'bisoprolol', 'carvedilol'],
  },
  {
    className: 'corticosteroid',
    tokens: ['prednisolone', 'prednisone', 'dexamethasone', 'methylprednisolone'],
  },
  {
    className: 'metformin',
    tokens: ['metformin'],
  },
  {
    className: 'aspirin',
    tokens: ['aspirin', 'acetylsalicylic'],
  },
  {
    className: 'ace_arb',
    tokens: ['enalapril', 'ramipril', 'lisinopril', 'losartan', 'telmisartan', 'valsartan'],
  },
  {
    className: 'statin',
    tokens: ['atorvastatin', 'rosuvastatin', 'simvastatin'],
  },
]

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9+./\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function medicineSearchText(medicine: MedicineSafetyInput): string {
  return normalize(
    [medicine.medicineName, medicine.genericName ?? '', medicine.strength ?? ''].join(
      ' ',
    ),
  )
}

export function detectTherapeuticClasses(
  medicine: MedicineSafetyInput,
): TherapeuticClass[] {
  const haystack = medicineSearchText(medicine)
  const matched = new Set<TherapeuticClass>()
  for (const rule of CLASS_RULES) {
    if (rule.tokens.some((token) => haystack.includes(token))) {
      matched.add(rule.className)
    }
  }
  return [...matched]
}

function factorMentions(factor: string, needles: string[]): boolean {
  const normalizedFactor = normalize(factor)
  return needles.some((needle) => normalizedFactor.includes(needle))
}

function isAllergyFactor(factor: string): boolean {
  return factorMentions(factor, [
    'allerg',
    'penicillin',
    'amoxicillin',
    'nsaid',
    'aspirin',
    'ibuprofen',
    'diclofenac',
    'sulfa',
    'sulfonamide',
    'bactrim',
  ])
}

type ConflictSeed = {
  severity: ClinicalSafetySeverity
  factorType: ClinicalSafetyFactorType
  matchedPatientFactor: string
  medicine: MedicineSafetyInput
  reason: string
}

function collectAllergyConflicts(
  allergies: string[],
  medicines: MedicineSafetyInput[],
): ConflictSeed[] {
  const seeds: ConflictSeed[] = []

  for (const allergy of allergies) {
    const allergyNorm = normalize(allergy)
    for (const medicine of medicines) {
      if (!medicine.medicineName.trim() && !medicine.genericName?.trim()) {
        continue
      }
      const classes = detectTherapeuticClasses(medicine)
      const haystack = medicineSearchText(medicine)

      const penicillinHit =
        factorMentions(allergy, ['penicillin', 'amoxicillin', 'beta-lactam', 'betalactam']) &&
        (classes.includes('penicillin') || haystack.includes('penicillin'))
      const nsaidHit =
        factorMentions(allergy, ['nsaid', 'ibuprofen', 'diclofenac', 'naproxen', 'aspirin']) &&
        (classes.includes('nsaid') || classes.includes('aspirin'))
      const sulfaHit =
        factorMentions(allergy, ['sulfa', 'sulfonamide', 'bactrim', 'co-trimoxazole']) &&
        classes.includes('sulfa')
      const directNameHit =
        allergyNorm.length >= 3 &&
        (haystack.includes(allergyNorm) ||
          allergyNorm.split(' ').some((part) => part.length >= 4 && haystack.includes(part)))

      if (penicillinHit || nsaidHit || sulfaHit || directNameHit) {
        seeds.push({
          severity: 'allergy',
          factorType: 'allergy',
          matchedPatientFactor: allergy,
          medicine,
          reason: penicillinHit
            ? 'Penicillin-class / beta-lactam cross-reactivity risk'
            : nsaidHit
              ? 'NSAID / aspirin allergy cross-reactivity risk'
              : sulfaHit
                ? 'Sulfa / sulfonamide allergy risk'
                : 'Medicine name matches a recorded allergy',
        })
      }
    }
  }

  return seeds
}

function collectConditionConflicts(
  conditions: string[],
  medicines: MedicineSafetyInput[],
  patient: ClinicalSafetyPatientInput,
): ConflictSeed[] {
  const seeds: ConflictSeed[] = []

  for (const condition of conditions) {
    for (const medicine of medicines) {
      if (!medicine.medicineName.trim() && !medicine.genericName?.trim()) {
        continue
      }
      const classes = detectTherapeuticClasses(medicine)

      const asthma =
        factorMentions(condition, ['asthma', 'wheeze', 'copd']) &&
        (classes.includes('nsaid') ||
          classes.includes('aspirin') ||
          classes.includes('beta_blocker'))
      const hypertension =
        factorMentions(condition, ['hypertension', 'high blood pressure', 'htn']) &&
        classes.includes('nsaid')
      const diabetes =
        factorMentions(condition, ['diabetes', 't2dm', 'dm']) &&
        classes.includes('corticosteroid')
      const kidney =
        factorMentions(condition, [
          'kidney',
          'renal',
          'ckd',
          'nephropathy',
          'chronic kidney',
        ]) &&
        (classes.includes('nsaid') ||
          classes.includes('metformin') ||
          classes.includes('ace_arb'))
      const liver =
        factorMentions(condition, ['liver', 'hepatic', 'hepatitis', 'cirrhosis']) &&
        (classes.includes('statin') || normalize(medicine.medicineName).includes('paracetamol') ||
          normalize(medicine.genericName ?? '').includes('paracetamol'))
      const ihdAspirin =
        factorMentions(condition, ['ischemic heart', 'ihd', 'cad', 'coronary']) &&
        classes.includes('nsaid') &&
        !classes.includes('aspirin')

      if (asthma || hypertension || diabetes || kidney || liver || ihdAspirin) {
        seeds.push({
          severity: 'condition',
          factorType: 'chronicCondition',
          matchedPatientFactor: condition,
          medicine,
          reason: asthma
            ? 'Asthma/COPD — avoid NSAIDs/aspirin/non-selective beta-blockers when possible'
            : hypertension
              ? 'Hypertension — NSAIDs may worsen BP / fluid retention'
              : diabetes
                ? 'Diabetes — systemic steroids can raise blood glucose'
                : kidney
                  ? 'Kidney disease — nephrotoxic / renally cleared drug caution'
                  : liver
                    ? 'Liver disease — hepatotoxic / dose-adjustment caution'
                    : 'Heart disease — non-aspirin NSAIDs may increase cardiovascular risk',
        })
      }
    }
  }

  // Pregnancy / pediatric cautions from demographics (notes), not chronicConditions list
  for (const medicine of medicines) {
    if (!medicine.medicineName.trim() && !medicine.genericName?.trim()) {
      continue
    }
    const classes = detectTherapeuticClasses(medicine)
    const pregnancyNote = conditions.find((c) =>
      factorMentions(c, ['pregnan', 'antenatal', 'lactat', 'breastfeed']),
    )
    if (
      pregnancyNote &&
      (classes.includes('ace_arb') ||
        classes.includes('statin') ||
        classes.includes('nsaid'))
    ) {
      seeds.push({
        severity: 'caution',
        factorType: 'chronicCondition',
        matchedPatientFactor: pregnancyNote,
        medicine,
        reason: 'Pregnancy/lactation note — teratogenic or fetal-risk drug class',
      })
    }

    if (
      typeof patient.age === 'number' &&
      patient.age < 16 &&
      classes.includes('aspirin')
    ) {
      seeds.push({
        severity: 'caution',
        factorType: 'chronicCondition',
        matchedPatientFactor: `Pediatric age ${patient.age}y`,
        medicine,
        reason: 'Pediatric caution — aspirin associated with Reye syndrome risk',
      })
    }
  }

  return seeds
}

function mergeAlerts(seeds: ConflictSeed[]): ClinicalSafetyAlert[] {
  const grouped = new Map<string, ClinicalSafetyAlert>()

  for (const seed of seeds) {
    const drugLabel =
      seed.medicine.medicineName.trim() ||
      seed.medicine.genericName?.trim() ||
      'Unnamed medicine'
    const key = [
      seed.severity,
      seed.factorType,
      normalize(seed.matchedPatientFactor),
      normalize(seed.reason),
    ].join('|')

    const existing = grouped.get(key)
    if (existing) {
      if (!existing.medicineIds.includes(seed.medicine.id)) {
        existing.medicineIds.push(seed.medicine.id)
      }
      if (!existing.drugNames.includes(drugLabel)) {
        existing.drugNames.push(drugLabel)
      }
      continue
    }

    grouped.set(key, {
      id: key,
      severity: seed.severity,
      factorType: seed.factorType,
      matchedPatientFactor: seed.matchedPatientFactor,
      drugNames: [drugLabel],
      medicineIds: [seed.medicine.id],
      reason: seed.reason,
    })
  }

  const severityRank: Record<ClinicalSafetySeverity, number> = {
    allergy: 0,
    condition: 1,
    caution: 2,
  }

  return [...grouped.values()].sort(
    (a, b) => severityRank[a.severity] - severityRank[b.severity],
  )
}

/**
 * Returns clinical safety alerts for the prescribed set.
 * Empty medicines or empty risk factors yield an empty array.
 */
export function matchClinicalSafetyAlerts(
  patient: ClinicalSafetyPatientInput,
  medicines: MedicineSafetyInput[],
): ClinicalSafetyAlert[] {
  const usableMedicines = medicines.filter(
    (med) => med.medicineName.trim().length > 0 || Boolean(med.genericName?.trim()),
  )
  if (usableMedicines.length === 0) {
    return []
  }

  const seeds: ConflictSeed[] = [
    ...collectAllergyConflicts(patient.allergies, usableMedicines),
    ...collectConditionConflicts(
      patient.chronicConditions,
      usableMedicines,
      patient,
    ),
  ]

  // Also treat allergy-like chronic notes if mis-filed
  const allergyLikeConditions = patient.chronicConditions.filter(isAllergyFactor)
  if (allergyLikeConditions.length > 0) {
    seeds.push(...collectAllergyConflicts(allergyLikeConditions, usableMedicines))
  }

  return mergeAlerts(seeds)
}

export function requiresClinicalSafetyAcknowledgment(
  alerts: ClinicalSafetyAlert[],
): boolean {
  return alerts.some(
    (alert) => alert.severity === 'allergy' || alert.severity === 'condition',
  )
}
