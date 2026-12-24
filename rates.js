// Exhibit A, printed pages 38 and 39. Four rates per job, effective Aug 15 of 2023, 2024, 2025, 2026.
const Rates = (() => {
  const t1 = `Woodyard
Operator|36.26 37.35 38.47 39.62
Purchased Chip Handler|35.79 36.86 37.97 39.11
Screenroom Operator|35.54 36.61 37.71 38.84
Log Handler / P&H Crane|35.49 36.55 37.65 38.78
Cutting Room Operator|32.06 33.02 34.01 35.03
Chip Handler|30.13 31.03 31.96 32.92
Bark Handler|29.76 30.65 31.57 32.52
Woodyard Asst.|28.89 29.76 30.65 31.57
Laborer (Grandfather)|23.75 24.46 25.19 25.95
Laborer|18.18 18.73 19.29 19.87
Pulp
Lead operator|43.14 44.39 45.68 47.01
Stock & Chemical Operator|41.64 42.89 44.18 45.51
Stock Assistant Operator|39.57 40.76 41.98 43.24
Chemical Assistant Operator|36.84 37.95 39.09 40.26
Stock Side Helper / Service Oper|34.32 35.35 36.41 37.50
Pulp Mill Helper|26.33 27.12 27.93 28.77
Laborer (Grandfather)|22.10 22.76 23.44 24.14
Laborer|18.18 18.73 19.29 19.87
Power
Control Room Operator "A"|41.64 42.89 44.18 45.51
Control Room Operator "B"|38.61 39.77 40.96 42.19
Control Room Operator "C+"|36.94 38.05 39.19 40.37
Operator "C"|35.87 36.95 38.06 39.20
Operator "D"|34.69 35.73 36.80 37.91
Operator No. 1|33.70 34.71 35.75 36.83
Operator No. 2|31.18 32.12 33.08 34.07
Filter Plant Operator|31.42 32.36 33.33 34.33
Utility A|29.53 30.42 31.33 32.27
Auxiliary|28.57 29.43 30.31 31.22
Utility B / Sludge|25.92 25.92 26.70 27.50
Laborer (Grandfather)|24.60 25.34 26.10 26.88
Laborer|18.18 18.73 19.29 19.87
Paper Machine 1 & 3
Lead operator|43.14 44.39 45.68 47.01
Wet end / Dry end / Outside Wet end tech|41.64 42.89 44.18 45.51
3rd hand Winder tech|38.05 39.19 40.37 41.58
4th hand Winder Asst tech|36.79 37.89 39.03 40.20
Machine helper|35.00 36.05 37.13 38.24
Quality Tester|34.51 35.55 36.62 37.72
5th hand A|34.09 35.11 36.16 37.25
5th hand B|31.99 32.95 33.94 34.96
Paper Tester|30.39 31.30 32.24 33.21
6th hand|29.42 30.30 31.21 32.15
7th hand / Outside Pulper oper|28.52 29.38 30.26 31.17
Laborer (Grandfather)|24.60 25.34 26.10 26.88
Laborer|18.18 18.73 19.29 19.87
Coating & Additives
Coating & Additives Operator|39.05 40.22 41.43 42.67
Assistant Coating & Additives Oper|36.63 37.73 38.86 40.03
Auxiliary|28.51 29.37 30.25 31.16
Laborer (Grandfather)|24.60 25.34 26.10 26.88
Laborer|18.18 18.73 19.29 19.87
PS&D
Operator|33.03 33.03 33.03 33.03
Scale Man|32.13 32.13 32.13 32.13
Rewinder Man|28.98 28.98 28.98 28.98
Operator/Finisher|27.89 27.89 27.89 27.89
Finisher|26.70 26.70 26.70 26.70
Checker|33.02 33.02 33.02 33.02
Assistant Checker|31.12 31.12 31.12 31.12
Lift Truck Operator/Checker|30.61 30.61 30.61 30.61
Lift Truck Operator/Driver|27.89 27.89 27.89 27.89
Laborer (Grandfather)|23.88 23.88 23.88 23.88
Laborer|18.18 18.73 19.29 19.87
Stores (8-hour rate)
Storeroom Attendant|30.18 30.18 30.18 30.18
Laborer (Grandfather)|24.08 24.08 24.08 24.08
Laborer|18.18 18.73 19.29 19.87`;
  const t2 = `Woodyard
Operator|31.95 34.06 36.23 39.62
Purchased Chip Handler|29.76 32.70 35.73 39.11
Screenroom Operator|29.68 32.54 35.48 38.84
Log Handler / P&H Crane|29.66 32.50 35.42 38.78
Cutting Room Operator|28.77 30.69 32.67 35.03
Chip Handler|28.32 29.78 31.28 32.92
Bark Handler|25.25 27.51 29.83 32.52
Woodyard Asst.|25.01 27.02 29.09 31.57
Laborer|18.18 18.73 19.29 19.87
Pulp
Stock & Chemical Operator|38.46 40.67 42.95 45.51
Stock Assistant Operator|35.61 37.99 40.44 43.24
Chemical Assistant Operator|31.64 34.31 37.06 40.26
Stock Side Helper / Service Oper|28.30 31.05 33.88 37.50
Pulp Mill Helper|22.10 24.21 26.39 28.77
Laborer|18.18 18.73 19.29 19.87
Power
Control Room Operator "A"|38.46 40.67 42.95 45.51
Control Room Operator "B"|35.72 37.75 39.85 42.19
Control Room Operator "C+"|33.32 35.51 37.76 40.37
Operator "C"|31.07 33.60 36.21 39.20
Operator "D"|29.79 32.30 34.89 37.91
Operator No. 1|28.45 30.93 33.47 36.83
Operator No. 2|26.92 29.13 31.45 34.07
Filter Plant Operator|26.24 28.62 31.08 34.33
Utility A|24.88 27.18 29.54 32.27
Auxiliary|23.99 26.27 28.62 31.22
Utility B / Sludge|20.66 22.61 25.50 27.50
Laborer|18.18 18.73 19.29 19.87
Paper Machine 1 & 3
Wet end / Dry end / Outside Wet end|38.46 40.67 42.95 45.51
3rd hand Winder tech|35.52 37.37 39.23 41.58
4th hand Winder Asst tech|34.60 36.37 38.21 40.20
Machine helper|31.48 33.59 35.76 38.24
Quality Tester|27.42 33.00 35.25 37.72
5th hand A|30.63 32.73 34.89 37.25
5th hand B|27.77 30.00 32.30 34.96
Paper Tester|24.75 27.15 29.63 33.21
6th hand|24.16 26.64 29.19 32.15
7th hand|22.93 25.47 28.09 31.17
Laborer|18.18 18.73 19.29 19.87
Coating & Additives
Coating & Additives Operator|36.14 38.19 40.29 42.67
Asst Coating & Additives Oper|31.23 33.94 36.74 40.02
Auxiliary|22.93 25.47 28.09 31.15
Laborer|18.18 18.73 19.29 19.87
PS&D
Operator|27.98 29.92 31.92 33.03
Scale Man|26.29 28.68 31.14 32.13
Rewinder Man|23.48 25.64 27.86 28.98
Operator/Finisher|22.93 24.72 26.58 27.89
Finisher|22.31 24.08 25.90 26.70
Checker|27.12 29.54 32.02 33.02
Assistant Checker|24.14 26.97 29.88 31.12
Lift Truck Operator/Checker|23.93 26.55 29.25 30.31
Lift Truck Operator/Driver|22.61 24.72 26.91 27.89
Laborer|18.18 18.73 19.29 19.87
Stores (8-hour rate)
Storeroom Attendant|23.24 25.74 28.31 30.18
Laborer|18.18 18.73 19.29 19.78`;
  const list = [];
  [t1, t2].forEach((t, i) => {
    let dept = '';
    for (const l of t.split('\n')) {
      const [job, r] = l.split('|');
      if (!r) dept = job; else list.push({ id: (i + 1) + '/' + dept + '/' + job, tier: i + 1, dept, job, r: r.split(' ').map(Number) });
    }
  });
  const find = id => list.find(x => x.id === id);
  const on = (id, date) => { const x = find(id); return x ? x.r[Math.max(0, Math.min(3, +date.slice(0, 4) - 2023 - (date.slice(5) < '08-15' ? 1 : 0)))] : 0; };
  return { list, find, on };
})();
if (typeof module !== 'undefined') module.exports = Rates;
