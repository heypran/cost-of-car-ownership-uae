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
  return function Budget({inputs}) {
    const selection = useSaved(selectionKey, initial)
    const profile = profiles.find(p => p.id === selection.state.profileId) || profiles[0]
    const {state, set} = useSaved('car-budget:v1', {})
    const {overrides, extras, months} = state[profile.id] || empty
    const save = patch => set(profile.id, {overrides, extras, months, ...patch})
    const base = React.useMemo(() => estimate(inputs, profile), [inputs, profile])
    const rows = fields.map(([key,label,period=1]) => {
      const suggested = key === 'inspection' ? 0 : monthly(base,key)*period
      const value = overrides[key] ?? ''
      return {key,label,period,suggested,value,cost:(value === '' ? suggested : amount(value))/period}
    })
    const total = once => extras.reduce((sum,x) => sum + (x.once === once ? amount(x.amount) : 0), 0)
    const recurring = rows.reduce((sum,x) => sum+x.cost,0) + total(false)
    const upfront = base.upfrontCash + total(true)
    const term = Math.max(1,Math.floor(amount(months)))
    const update = (i,patch) => save({extras:extras.map((x,j) => i===j ? {...x,...patch} : x)})
    const line = (name,value) => h('div',{className:'budget-line'},name,h('strong',null,format(value)))
    return h('div',{className:'budget'},
      h('section',null,
        h('label',null,'Car & trim',h('select',{value:profile.id,onChange:e=>selection.set('profileId',e.target.value)},
          profiles.map(p=>h('option',{key:p.id,value:p.id},title(p)+' · '+money(p.price))))),
        h('p',null,'Estimates use ',inputs.kmPerMonth,' km/month and your ',h('a',{href:'#monthly-cost'},'Monthly cost settings'),'. Enter your actual bills in AED. Clear a field to restore its estimate. Changes save per car on this device.'),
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
        h('div',{className:'budget-total','aria-live':'polite'},'Monthly budget',h('h2',null,format(recurring+total(true)/term)),'Including custom one-time costs'),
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
        h('p',null,'Only custom one-time expenses are spread across months. Down payment and initial fees stay separate. EMI applies during the loan term. Depreciation is excluded.')))
  }
}
