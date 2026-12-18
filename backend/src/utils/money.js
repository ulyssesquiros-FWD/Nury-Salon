function roundMoney(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

function addMoney(a, b) {
  return roundMoney(Number(a || 0) + Number(b || 0));
}

function subtractMoney(a, b) {
  return roundMoney(Number(a || 0) - Number(b || 0));
}

function multiplyMoney(unitPrice, quantity) {
  return roundMoney(Number(unitPrice || 0) * Number(quantity || 0));
}

module.exports = {
  roundMoney,
  addMoney,
  subtractMoney,
  multiplyMoney,
};
