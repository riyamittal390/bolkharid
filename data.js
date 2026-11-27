// pack = ek order unit, price = ek unit ka last bill rate, target = kitne unit mangane hain
const P = (id, name, hi, pack, price, supplier, status, target, aliases) =>
  ({ id, name, hi, pack, price, supplier, status, target, aliases })

export const SUPPLIERS = {
  sharma: { name: 'Sharma Distributors', credit: true },
  gupta: { name: 'Gupta Traders', credit: false },
}

export const PRODUCTS = [
  P('maggi', 'Maggi', 'मैगी', 'packet', 14, 'sharma', 'ok', 48, ['maggi', 'meggi', 'magi', 'noodles', 'मैगी', 'मेगी']),
  P('atta', 'Atta', 'आटा', 'bori', 1450, 'gupta', 'low', 2, ['atta', 'aata', 'ata', 'flour', 'आटा']),
  P('tel', 'Tel', 'तेल', 'litre', 135, 'sharma', 'ok', 12, ['tel', 'tail', 'oil', 'sarson tel', 'तेल']),
  P('biscuit', 'Biscuit', 'बिस्कुट', 'packet', 10, 'sharma', 'ok', 40, ['biscuit', 'biskut', 'biskit', 'parle', 'बिस्कुट', 'बिस्किट']),
  P('lux_s', 'Lux chhota', 'लक्स छोटा', 'piece', 10, 'sharma', 'ok', 24, ['lux chhota', 'lux chota', 'chhota lux', 'लक्स छोटा']),
  P('lux_b', 'Lux bada', 'लक्स बड़ा', 'piece', 38, 'sharma', 'ok', 12, ['lux bada', 'lux bara', 'bada lux', 'लक्स बड़ा']),
  P('chai', 'Chai patti', 'चाय पत्ती', 'packet', 120, 'sharma', 'low', 10, ['chai patti', 'chai', 'chaipatti', 'tea', 'chay', 'चाय पत्ती', 'चाय']),
  P('namak', 'Namak', 'नमक', 'packet', 28, 'gupta', 'ok', 20, ['namak', 'salt', 'nimak', 'नमक']),
  P('cheeni', 'Cheeni', 'चीनी', 'kg', 44, 'gupta', 'ok', 25, ['cheeni', 'chini', 'shakkar', 'sugar', 'चीनी', 'शक्कर']),
  P('chawal', 'Chawal', 'चावल', 'bori', 1200, 'gupta', 'ok', 1, ['chawal', 'chaval', 'rice', 'चावल']),
  P('dal', 'Dal', 'दाल', 'kg', 110, 'gupta', 'ok', 10, ['dal', 'daal', 'arhar', 'दाल']),
  P('surf', 'Surf', 'सर्फ', 'packet', 55, 'sharma', 'ok', 12, ['surf', 'surf excel', 'detergent', 'सर्फ']),
  P('paste', 'Colgate', 'कोलगेट', 'piece', 52, 'sharma', 'ok', 12, ['colgate', 'toothpaste', 'paste', 'कोलगेट']),
  P('haldi', 'Haldi', 'हल्दी', 'packet', 35, 'gupta', 'ok', 15, ['haldi', 'turmeric', 'हल्दी']),
  P('doodh', 'Milk powder', 'दूध पाउडर', 'packet', 90, 'sharma', 'ok', 6, ['milk powder', 'doodh powder', 'dudh', 'दूध पाउडर']),
]

export const BILLS = [
  { supplier: 'sharma', items: [['maggi', 14], ['tel', 135], ['biscuit', 10], ['lux_s', 10], ['chai', 120]] },
  { supplier: 'gupta', items: [['atta', 1450], ['namak', 28], ['cheeni', 44], ['dal', 110], ['haldi', 35]] },
]
