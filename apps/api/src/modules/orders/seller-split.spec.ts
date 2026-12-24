import { splitAcrossSellers } from "./seller-split";

describe("splitAcrossSellers", () => {
  it("charges a single seller the whole basket including delivery", () => {
    const [share] = splitAcrossSellers({
      currency: "SEK",
      lines: [{ storeId: "a", quantity: 1, lineTotal: "100.00" }],
      deliveryFee: "25.00",
      commissionPerUnitMinor: 0,
    });

    expect(share).toEqual({
      storeId: "a",
      quantity: 1,
      goods: 10_000,
      deliveryShare: 2_500,
      amount: 12_500,
      commission: 0,
      platformFee: 2_500,
    });
  });

  it("gives each seller their own goods and a proportional slice of delivery", () => {
    const shares = splitAcrossSellers({
      currency: "SEK",
      lines: [
        { storeId: "a", quantity: 1, lineTotal: "75.00" },
        { storeId: "b", quantity: 1, lineTotal: "25.00" },
      ],
      deliveryFee: "20.00",
      commissionPerUnitMinor: 0,
    });

    expect(shares.map((s) => s.deliveryShare)).toEqual([1_500, 500]);
    expect(shares.map((s) => s.amount)).toEqual([9_000, 3_000]);
  });

  it("distributes an indivisible delivery fee instead of dropping a cent", () => {
    const shares = splitAcrossSellers({
      currency: "SEK",
      lines: [
        { storeId: "a", quantity: 1, lineTotal: "10.00" },
        { storeId: "b", quantity: 1, lineTotal: "10.00" },
        { storeId: "c", quantity: 1, lineTotal: "10.00" },
      ],
      deliveryFee: "0.10",
      commissionPerUnitMinor: 0,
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
          quantity: i + 1,
          lineTotal,
        }));
        const shares = splitAcrossSellers({
          currency: "SEK",
          lines,
          deliveryFee: delivery,
          commissionPerUnitMinor: 100,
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
        { storeId: "a", quantity: 1, lineTotal: "10.00" },
        { storeId: "b", quantity: 1, lineTotal: "5.00" },
        { storeId: "a", quantity: 1, lineTotal: "30.00" },
      ],
      deliveryFee: "0.00",
      commissionPerUnitMinor: 0,
    });

    expect(shares).toHaveLength(2);
    expect(shares[0]).toMatchObject({ storeId: "a", goods: 4_000 });
    expect(shares[1]).toMatchObject({ storeId: "b", goods: 500 });
  });

  it("charges the per-item fee once for every item, not once per line", () => {
    const [share] = splitAcrossSellers({
      currency: "PKR",
      lines: [
        { storeId: "a", quantity: 3, lineTotal: "600.00" },
        { storeId: "a", quantity: 2, lineTotal: "400.00" },
      ],
      deliveryFee: "0.00",
      commissionPerUnitMinor: 100, // PKR 1 an item
    });

    expect(share.quantity).toBe(5);
    expect(share.commission).toBe(500);
  });

  it("takes commission from goods only, never from delivery twice", () => {
    const [share] = splitAcrossSellers({
      currency: "PKR",
      lines: [{ storeId: "a", quantity: 4, lineTotal: "2000.00" }],
      deliveryFee: "50.00",
      commissionPerUnitMinor: 100,
    });

    expect(share.commission).toBe(400);
    // The platform keeps its per-item fee plus the delivery it allocated.
    expect(share.platformFee).toBe(400 + 5_000);
    // The seller nets their goods less commission.
    expect(share.amount - share.platformFee).toBe(200_000 - 400);
  });

  it("does not charge a seller more commission than their goods earned", () => {
    // Five items at 10 paisa each is 50 paisa of goods against PKR 5 of fee.
    const [share] = splitAcrossSellers({
      currency: "PKR",
      lines: [{ storeId: "a", quantity: 5, lineTotal: "0.50" }],
      deliveryFee: "0.00",
      commissionPerUnitMinor: 100,
    });

    expect(share.commission).toBe(50);
    expect(share.amount - share.platformFee).toBe(0);
  });

  it("caps per seller, so a cheap item does not spoil an ordinary basket", () => {
    const [share] = splitAcrossSellers({
      currency: "PKR",
      lines: [
        { storeId: "a", quantity: 1, lineTotal: "0.50" },
        { storeId: "a", quantity: 1, lineTotal: "500.00" },
      ],
      deliveryFee: "0.00",
      commissionPerUnitMinor: 100,
    });

    // Both items are charged in full: the cap bites on the seller's total,
    // which is nowhere near it, not on the cheap line on its own.
    expect(share.commission).toBe(200);
  });

  it("never lets the platform fee exceed what the buyer is charged", () => {
    const shares = splitAcrossSellers({
      currency: "PKR",
      lines: [
        { storeId: "a", quantity: 40, lineTotal: "1.00" },
        { storeId: "b", quantity: 40, lineTotal: "1.00" },
      ],
      deliveryFee: "40.00",
      commissionPerUnitMinor: 100, // PKR 40 of fee against PKR 1 of goods
    });

    for (const share of shares)
      expect(share.platformFee).toBeLessThanOrEqual(share.amount);
  });

  it("handles a zero-decimal currency without inventing a subunit", () => {
    const shares = splitAcrossSellers({
      currency: "JPY",
      lines: [
        { storeId: "a", quantity: 1, lineTotal: "1000" },
        { storeId: "b", quantity: 1, lineTotal: "500" },
      ],
      deliveryFee: "300",
      commissionPerUnitMinor: 0,
    });

    expect(shares.map((s) => s.amount)).toEqual([1_200, 600]);
    expect(shares.reduce((sum, s) => sum + s.amount, 0)).toBe(1_800);
  });

  it("allocates delivery evenly when nothing has a price to weigh by", () => {
    const shares = splitAcrossSellers({
      currency: "SEK",
      lines: [
        { storeId: "a", quantity: 1, lineTotal: "0.00" },
        { storeId: "b", quantity: 1, lineTotal: "0.00" },
      ],
      deliveryFee: "0.05",
      commissionPerUnitMinor: 100,
    });

    expect(shares.map((s) => s.deliveryShare)).toEqual([3, 2]);
  });

  it("refuses an empty basket rather than charging nothing", () => {
    expect(() =>
      splitAcrossSellers({
        currency: "SEK",
        lines: [],
        deliveryFee: "0.00",
        commissionPerUnitMinor: 0,
      }),
    ).toThrow(/empty basket/);
  });

  it.each([-1, 2.5])("refuses a commission of %s minor units", (rate) => {
    expect(() =>
      splitAcrossSellers({
        currency: "SEK",
        lines: [{ storeId: "a", quantity: 1, lineTotal: "10.00" }],
        deliveryFee: "0.00",
        commissionPerUnitMinor: rate,
      }),
    ).toThrow();
  });

  it.each([0, -1, 1.5])("refuses a line of %s items", (quantity) => {
    expect(() =>
      splitAcrossSellers({
        currency: "SEK",
        lines: [{ storeId: "a", quantity, lineTotal: "10.00" }],
        deliveryFee: "0.00",
        commissionPerUnitMinor: 100,
      }),
    ).toThrow(/at least one item/);
  });

  it("refuses a negative line, rather than crediting a buyer mid-split", () => {
    expect(() =>
      splitAcrossSellers({
        currency: "SEK",
        lines: [{ storeId: "a", quantity: 1, lineTotal: "-5.00" }],
        deliveryFee: "0.00",
        commissionPerUnitMinor: 0,
      }),
    ).toThrow(/negative/);
  });
});
