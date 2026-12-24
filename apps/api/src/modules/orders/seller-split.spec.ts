import { splitAcrossSellers } from "./seller-split";

describe("splitAcrossSellers", () => {
  it("charges a single seller the whole basket including delivery", () => {
    const [share] = splitAcrossSellers({
      currency: "SEK",
      lines: [{ storeId: "a", lineTotal: "100.00" }],
      deliveryFee: "25.00",
      commissionBps: 0,
    });

    expect(share).toEqual({
      storeId: "a",
      goods: 10_000,
      deliveryShare: 2_500,
      amount: 12_500,
      commission: 0,
      applicationFee: 2_500,
    });
  });

  it("gives each seller their own goods and a proportional slice of delivery", () => {
    const shares = splitAcrossSellers({
      currency: "SEK",
      lines: [
        { storeId: "a", lineTotal: "75.00" },
        { storeId: "b", lineTotal: "25.00" },
      ],
      deliveryFee: "20.00",
      commissionBps: 0,
    });

    expect(shares.map((s) => s.deliveryShare)).toEqual([1_500, 500]);
    expect(shares.map((s) => s.amount)).toEqual([9_000, 3_000]);
  });

  it("distributes an indivisible delivery fee instead of dropping a cent", () => {
    const shares = splitAcrossSellers({
      currency: "SEK",
      lines: [
        { storeId: "a", lineTotal: "10.00" },
        { storeId: "b", lineTotal: "10.00" },
        { storeId: "c", lineTotal: "10.00" },
      ],
      deliveryFee: "0.10",
      commissionBps: 0,
    });

    // 10 öre across three equal sellers: 4, 3, 3 — never 3, 3, 3.
    expect(shares.map((s) => s.deliveryShare)).toEqual([4, 3, 3]);
    expect(shares.reduce((sum, s) => sum + s.deliveryShare, 0)).toBe(10);
  });

  it("always charges exactly the order total, across many awkward baskets", () => {
    const amounts = ["0.01", "0.07", "3.33", "19.99", "1250.45", "7.77"];
    for (const delivery of ["0.00", "0.01", "0.99", "25.00", "3.33"]) {
      for (let count = 1; count <= amounts.length; count += 1) {
        const lines = amounts.slice(0, count).map((lineTotal, i) => ({
          storeId: `store-${i}`,
          lineTotal,
        }));
        const shares = splitAcrossSellers({
          currency: "SEK",
          lines,
          deliveryFee: delivery,
          commissionBps: 250,
        });

        const goods = lines.reduce(
          (sum, l) => sum + Math.round(Number(l.lineTotal) * 100),
          0,
        );
        const expected = goods + Math.round(Number(delivery) * 100);
        expect(shares.reduce((sum, s) => sum + s.amount, 0)).toBe(expected);
      }
    }
  });

  it("adds several lines from the same seller into one charge", () => {
    const shares = splitAcrossSellers({
      currency: "SEK",
      lines: [
        { storeId: "a", lineTotal: "10.00" },
        { storeId: "b", lineTotal: "5.00" },
        { storeId: "a", lineTotal: "30.00" },
      ],
      deliveryFee: "0.00",
      commissionBps: 0,
    });

    expect(shares).toHaveLength(2);
    expect(shares[0]).toMatchObject({ storeId: "a", goods: 4_000 });
    expect(shares[1]).toMatchObject({ storeId: "b", goods: 500 });
  });

  it("takes commission from goods only, never from delivery twice", () => {
    const [share] = splitAcrossSellers({
      currency: "SEK",
      lines: [{ storeId: "a", lineTotal: "200.00" }],
      deliveryFee: "50.00",
      commissionBps: 1_000, // 10%
    });

    expect(share.commission).toBe(2_000);
    // The platform keeps its 10% of goods plus the delivery it allocated.
    expect(share.applicationFee).toBe(2_000 + 5_000);
    // The seller nets their goods less commission.
    expect(share.amount - share.applicationFee).toBe(18_000);
  });

  it("rounds commission down, so rounding favours the seller", () => {
    const [share] = splitAcrossSellers({
      currency: "SEK",
      lines: [{ storeId: "a", lineTotal: "0.99" }],
      deliveryFee: "0.00",
      commissionBps: 250, // 2.5% of 99 öre is 2.475
    });

    expect(share.commission).toBe(2);
  });

  it("never lets the platform fee exceed what the buyer is charged", () => {
    const shares = splitAcrossSellers({
      currency: "SEK",
      lines: [
        { storeId: "a", lineTotal: "1.00" },
        { storeId: "b", lineTotal: "1.00" },
      ],
      deliveryFee: "40.00",
      commissionBps: 10_000, // the whole sale
    });

    for (const share of shares)
      expect(share.applicationFee).toBeLessThanOrEqual(share.amount);
  });

  it("handles a zero-decimal currency without inventing a subunit", () => {
    const shares = splitAcrossSellers({
      currency: "JPY",
      lines: [
        { storeId: "a", lineTotal: "1000" },
        { storeId: "b", lineTotal: "500" },
      ],
      deliveryFee: "300",
      commissionBps: 0,
    });

    expect(shares.map((s) => s.amount)).toEqual([1_200, 600]);
    expect(shares.reduce((sum, s) => sum + s.amount, 0)).toBe(1_800);
  });

  it("allocates delivery evenly when nothing has a price to weigh by", () => {
    const shares = splitAcrossSellers({
      currency: "SEK",
      lines: [
        { storeId: "a", lineTotal: "0.00" },
        { storeId: "b", lineTotal: "0.00" },
      ],
      deliveryFee: "0.05",
      commissionBps: 500,
    });

    expect(shares.map((s) => s.deliveryShare)).toEqual([3, 2]);
  });

  it("refuses an empty basket rather than charging nothing", () => {
    expect(() =>
      splitAcrossSellers({
        currency: "SEK",
        lines: [],
        deliveryFee: "0.00",
        commissionBps: 0,
      }),
    ).toThrow(/empty basket/);
  });

  it.each([-1, 10_001, 2.5])(
    "refuses a commission of %s basis points",
    (bps) => {
      expect(() =>
        splitAcrossSellers({
          currency: "SEK",
          lines: [{ storeId: "a", lineTotal: "10.00" }],
          deliveryFee: "0.00",
          commissionBps: bps,
        }),
      ).toThrow();
    },
  );

  it("refuses a negative line, rather than crediting a buyer mid-split", () => {
    expect(() =>
      splitAcrossSellers({
        currency: "SEK",
        lines: [{ storeId: "a", lineTotal: "-5.00" }],
        deliveryFee: "0.00",
        commissionBps: 0,
      }),
    ).toThrow(/negative/);
  });
});
