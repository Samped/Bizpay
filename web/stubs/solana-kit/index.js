/** Local stub for optional Privy Solana peers (Bizpay is Ethereum-only). */
function stub(name) {
  const fn = () => {
    throw new Error(`Solana is not enabled in Bizpay (${name})`);
  };
  return new Proxy(fn, {
    get(_target, prop) {
      if (prop === "then") return undefined;
      if (typeof prop === "symbol") return undefined;
      return stub(`${name}.${String(prop)}`);
    },
    apply() {
      throw new Error(`Solana is not enabled in Bizpay (${name})`);
    },
  });
}

const api = new Proxy(
  {},
  {
    get(_target, prop) {
      if (prop === "__esModule") return true;
      if (prop === "default") return api;
      if (typeof prop === "symbol") return undefined;
      return stub(String(prop));
    },
  },
);

module.exports = api;
