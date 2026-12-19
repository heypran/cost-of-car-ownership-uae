// Use the same profiles, loan calculation and storage hook as Monthly cost.
window.createCarBudget = function (React, useSaved, selectionKey, initial, profiles, title, estimate, monthly, money) {
  const h = React.createElement
  const fields = [
    ['emi', 'Loan EMI'], ['fuel', 'Fuel & charging'], ['parking', 'Parking'],
    ['salik', 'Salik tolls'], ['wash', 'Car wash'], ['misc', 'Fines & misc.'],
    ['residualCabs', 'Occasional taxis'], ['insurance', 'Insurance', 12],
    ['registration', 'Registration renewal', 12], ['inspection', 'Inspection', 12],
    ['servicing', 'Maintenance & repairs', 12], ['tyres', 'Tyre reserve', 12]
  ]
  const empty = { overrides: {}, extras: [], months: 12 }
  const amount = n => Math.max(0, Number(n) || 0)
  const format = n => 'AED ' + n.toLocaleString('en-AE', {minimumFractionDigits:2, maximumFractionDigits:2})
  function number(label, value, change, placeholder) {
    return h('input', { type:'number', min:0, step:'any', inputMode:'decimal',
      'aria-label':label, value, placeholder, onChange:e => change(e.target.value === '' ? '' : amount(e.target.value)) })
  }
  const loanFields = [
    ['downPaymentPct', 'Down payment (%)', 0, 100],
    ['interestRatePct', 'Annual interest rate (%)', 0, 100],
    ['tenureMonths', 'Loan term (months)', 1, 120]
  ]
  function calculate(inputs, profile, {overrides = {}, extras = [], months = 12, loan = {}}) {
    const base = estimate({...inputs, ...loan}, profile)
    const rows = fields.map(([key,label,period=1]) => {
      const suggested = key === 'inspection' ? 0 : monthly(base,key)*period
      const value = overrides[key] ?? ''
      return {key,label,period,suggested,value,cost:(value === '' ? suggested : amount(value))/period}
    })
    const total = once => extras.reduce((sum,x) => sum + (x.once === once ? amount(x.amount) : 0), 0)
    const recurring = rows.reduce((sum,x) => sum+x.cost,0) + total(false)
    const upfront = base.upfrontCash + total(true)
    const term = Math.max(1,Math.floor(amount(months)))
    const originalPrice = base.inputs.carPrice
    const emi = rows.find(row => row.key === 'emi').cost
    const installments = emi * Math.max(1, Math.round(base.inputs.tenureMonths))
    const purchaseTotal = base.upfrontCash + installments
    return {base, rows, total, recurring, upfront, term, monthlyBudget:recurring + total(true)/term,
      originalPrice, installments, purchaseTotal}
  }

  const purchaseRows = [
    ['Original car price', c => c.originalPrice],
    ['Total EMI payments', c => c.installments],
    ['Total purchase cost after EMI', c => c.purchaseTotal],
    ['Difference from original price', c => c.purchaseTotal - c.originalPrice]
  ]

  function purchaseSummary(budget, line) {
    return h('div',null,
      h('h2',null,'Purchase cost after EMI'),
      purchaseRows.map(([label,value]) => line(label,value(budget),label)),
      h('p',null,'Includes the down payment, initial registration and fees, and all installments. Running costs and custom expenses are shown in the budget above.'))
  }

  return function Budget({inputs}) {
    const selection = useSaved(selectionKey, initial)
    const profile = profiles.find(p => p.id === selection.state.profileId) || profiles[0]
    const {state, set} = useSaved('car-budget:v1', {})
    const comparison = useSaved('car-budget:comparison:v1', {ids:[]})
    const {overrides, extras, months, loan = {}} = state[profile.id] || empty
    const save = patch => set(profile.id, {overrides, extras, months, loan, ...patch})
    const budget = React.useMemo(
      () => calculate(inputs, profile, state[profile.id] || empty), [inputs, profile, state])
    const {base, rows, total, recurring, upfront, term, monthlyBudget} = budget
    const cars = React.useMemo(() => comparison.state.ids.flatMap(id => {
      const car = profiles.find(p => p.id === id)
      return car ? [{car, ...calculate(inputs, car, state[id] || empty), extras:state[id]?.extras || []}] : []
    }), [inputs, state, comparison.state.ids])
    const available = profiles.filter(p => !comparison.state.ids.includes(p.id))
    const add = id => {
      if (!id) return
      const ids = comparison.state.ids.length ? comparison.state.ids : [profile.id]
      comparison.set('ids', [...new Set([...ids, id])])
    }
    const compareRows = [
      ['Monthly budget', c => format(c.monthlyBudget)],
      ['Recurring total', c => format(c.recurring)],
      ...rows.map(row => [row.label + ' / month', c => format(c.rows.find(r => r.key === row.key).cost)]),
      ['Custom monthly / month', c => format(c.total(false))],
      ['One-time extras / month', c => format(c.total(true)/c.term)],
      ['Total upfront', c => format(c.upfront)],
      ['Custom expense details', c => c.extras.length ? h('ul', null, c.extras.map((x,i) =>
        h('li',{key:i},(x.name.trim() || 'Unnamed expense') + ' · ' + format(amount(x.amount)) +
          (x.once ? ' one-time over ' + c.term + ' months' : ' / month')))) : '—'],
      ...purchaseRows.map(([label,value]) => [label, c => format(value(c))])
    ]
    const comparisonPanel = h('section',{className:'budget-comparison'},
      h('h2',null,'Compare monthly costs'),
      h('label',null,'Add a car to compare',h('select',{value:'',onChange:e=>add(e.target.value),disabled:!available.length},
        h('option',{value:''},available.length?'Choose a car':'All cars added'),
        available.filter(p => cars.length || p.id !== profile.id).map(p=>h('option',{key:p.id,value:p.id},title(p))))),
      cars.length ? h('div',{className:'budget-scroll',tabIndex:0,role:'region','aria-label':'Side-by-side cost comparison'},
        h('table',null,
          h('thead',null,h('tr',null,h('th',{scope:'col'},'Expense'),cars.map(({car})=>
            h('th',{key:car.id,scope:'col'},title(car),h('div',null,
              h('button',{onClick:()=>{ selection.set('profileId',car.id); document.getElementById('budget-car').focus() }},'Edit budget'),' ',
              h('button',{'aria-label':'Remove '+title(car),onClick:()=>comparison.set('ids',comparison.state.ids.filter(id=>id!==car.id))},'Remove')))))),
          h('tbody',null,compareRows.map(([label,cell])=>h('tr',{key:label},h('th',{scope:'row'},label),
            cars.map(c=>h('td',{key:c.car.id},cell(c)))))))) :
        h('p',null,'Choose another car to compare it with the car you’re editing.'))
    const update = (i,patch) => save({extras:extras.map((x,j) => i===j ? {...x,...patch} : x)})
    const line = (name,value,key) => h('div',{className:'budget-line',key},name,h('strong',null,format(value)))
    return h('div',{className:'budget'},
      h('section',null,
        h('label',null,'Car & trim',h('select',{id:'budget-car',value:profile.id,onChange:e=>selection.set('profileId',e.target.value)},
          profiles.map(p=>h('option',{key:p.id,value:p.id},title(p)+' · '+money(p.price))))),
        h('p',null,'Estimates use ',inputs.kmPerMonth,' km/month and your ',h('a',{href:'#monthly-cost'},'Monthly cost settings'),'. Enter your actual bills in AED. Clear a field to restore its estimate. Changes save per car on this device.'),
        h('h2',null,'Financing'),
        loanFields.map(([key,label,min,max]) => h('label',{key,className:'budget-line'},label,
          h('input',{type:'number',min,max,step:key==='interestRatePct'?'any':1,
            value:loan[key] ?? '',placeholder:String(inputs[key]),
            onChange:e=>{
              const next = {...loan}
              const value = e.target.value
              if (value === '') delete next[key]
              else next[key] = Math.min(max, Math.max(min, amount(value)))
              save({loan:next})
            }}))),
        h('label',{className:'budget-line'},'Interest calculation',
          h('select',{value:loan.rateType || '',onChange:e=>{
            const next = {...loan}
            if (e.target.value) next.rateType = e.target.value
            else delete next.rateType
            save({loan:next})
          }},h('option',{value:''},'Use shared setting (' + inputs.rateType + ')'),
          h('option',{value:'flat'},'Flat rate'),h('option',{value:'reducing'},'Reducing balance'))),
        h('p',null,'Clear a financing field to use the shared setting. Enter 100% down for a cash purchase. A manual Loan EMI amount overrides the calculated payment.'),
        [1,12].map(period=>h('div',{key:period},
          h('h2',null,period===1?'Monthly bills':'Annual bills'),
          rows.filter(x=>x.period===period).map(x=>h('label',{key:x.key,className:'budget-line'},x.label,
            number(x.label,x.value,value=>save({overrides:{...overrides,[x.key]:value}}),x.suggested.toFixed(2)))))),
        h('h2',null,'Custom expenses'),
        extras.map((x,i)=>h('div',{key:i,className:'budget-extra'},
          h('input',{'aria-label':'Expense name',placeholder:'e.g. Window tint',value:x.name,onChange:e=>update(i,{name:e.target.value})}),
          number('Expense amount',x.amount,amount=>update(i,{amount}),'AED'),
          h('select',{'aria-label':'Frequency',value:x.once?'once':'monthly',onChange:e=>update(i,{once:e.target.value==='once'})},
            h('option',{value:'monthly'},'Monthly'),h('option',{value:'once'},'One-time')),
          h('button',{onClick:()=>save({extras:extras.filter((_,j)=>i!==j)})},'Remove'))),
        h('button',{onClick:()=>save({extras:[...extras,{name:'',amount:'',once:false}]})},'+ Add expense')),
      h('aside',null,
        h('div',{className:'budget-total','aria-live':'polite'},'Monthly budget',h('h2',null,format(monthlyBudget)),'Including custom one-time costs'),
        line('Monthly bills',rows.filter(x=>x.period===1).reduce((s,x)=>s+x.cost,0)),
        line('Annual bills ÷ 12',rows.filter(x=>x.period===12).reduce((s,x)=>s+x.cost,0)),
        line('Custom monthly',total(false)),
        line('Recurring total',recurring),
        h('label',{className:'budget-line'},'Spread one-time extras over (months)',h('input',{type:'number',min:1,value:months,onChange:e=>save({months:e.target.value===''?'':Math.max(1,Math.floor(amount(e.target.value)))}),onBlur:()=>save({months:term})})),
        line('One-time share / month',total(true)/term),
        h('h2',null,'Upfront cash'),
        line('Down payment',base.downPayment),
        line('Initial registration & fees',base.upfrontCash-base.downPayment),
        line('One-time extras',total(true)),line('Total upfront',upfront),
        h('p',null,'Only custom one-time expenses are spread across months. Down payment and initial fees stay separate. EMI applies during the loan term. Depreciation is excluded.'),purchaseSummary(budget,line)),comparisonPanel)
  }
}
