import { PrismaClient } from "@prisma/client";
import { Request, Response } from "express";
import { hashPassword, comparePassword } from "../utils/hash";
import { generateToken } from "../utils/jwt";
import { generateMockCode } from "../utils/generateCode";

const prisma = new PrismaClient();

/**
 * Register User
 * body: { email, name?, password }
 */
export async function createUser(req: Request, res: Response) {
  try {
    const { email, name, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: "email & password required" });

    const passwordHash:string = await hashPassword(password);
    const user = await prisma.user.create({
      data: {
        email: email.toLowerCase(),
        name,
        password:passwordHash,
      },
    });
    res.json({ id: user.id, email: user.email, name: user.name });
  } catch (err: any) {
    if (err.code === "P2002") {
      return res.status(400).json({ error: "email already exists" });
    }
    res.status(500).json({ error: err.message });
  }
}

/**
 * Login User
 * body: { email, password }
 */
export async function loginUser(req: Request, res: Response) {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: "email & password required" });

    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!user) return res.status(401).json({ error: "Invalid credentials" });

    const valid = await comparePassword(password, user.password);
    if (!valid) return res.status(401).json({ error: "Invalid credentials" });

    const token = generateToken({ id: user.id, email: user.email });
    res.json({ token });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}


/**
 * Create a bill
 * body: { userId, amount, dueDate }   dueDate ISO string
 */
export async function createBill(req: Request, res: Response) {
  try {
    const { amount, dueDate } = req.body;
    const userId  = req.userId
    console.log(req.body,req.userId)
    if (!userId || amount == null || !dueDate)
      return res.status(400).json({ error: "userId, amount and dueDate required" });

    const bill = await prisma.bill.create({
      data: {
        userId,
        amount: Number(amount),
        dueDate: new Date(dueDate),
      },
    });
    res.json(bill);
  } catch (err: any) {
    res.status(500).json({ error: err.message || err });
  }
}

/**
 * Get bills for a user
 */
export async function getUserBills(req: Request, res: Response) {
  try {
    const userId  = req.userId;
    console.log(userId)
    const bills = await prisma.bill.findMany({
      where: { userId },
      orderBy: { dueDate: "desc" },
    });
    res.json(bills);
  } catch (err: any) {
    res.status(500).json({ error: err.message || err });
  }
}

/**
 * Pay a bill and run reward check.
 * body: { paidAt?: ISOstring, amountPaid?: number } - if paidAt not provided, server uses now()
 */
export async function payBill(req: Request, res: Response) {
  try {
    const { billId } = req.params;
    const { paidAt: paidAtBody, amountPaid } = req.body;

    const bill = await prisma.bill.findUnique({ where: { id: billId } });
    if (!bill) return res.status(404).json({ error: "bill not found" });

    const paidAt = paidAtBody ? new Date(paidAtBody) : new Date();
    const status = paidAt <= bill.dueDate ? "PAID" : "LATE";

    const updatedBill = await prisma.bill.update({
      where: { id: billId },
      data: {
        paidAt,
        amountPaid: amountPaid != null ? Number(amountPaid) : bill.amount,
        status,
      },
    });

    const userId = bill.userId;

    const lastThreePaid = await prisma.bill.findMany({
      where: {
        userId,
        paidAt: { not: null },
      },
      orderBy: { paidAt: "desc" },
      take: 3,
    });

    let rewardCreated = null;

    if (lastThreePaid.length >= 3) {
      const allOnTime = lastThreePaid.every(b => {
        if (!b.paidAt) return false;
        return b.paidAt <= b.dueDate;
      });

      if (allOnTime) {
        const earliestPaidAt = lastThreePaid.reduce((min, b) => (b.paidAt! < min ? b.paidAt! : min), lastThreePaid[0].paidAt!);

        const existing = await prisma.reward.findFirst({
          where: {
            userId,
            reason: "3 consecutive on-time payments",
            generatedAt: { gte: earliestPaidAt },
          },
        });

        if (!existing) {
          // create mock reward (example: $10 Amazon Gift Card)
          const amountCents = 1000; // $10
          const reward = await prisma.reward.create({
            data: {
              userId,
              title: "$10 Amazon Gift Card",
              description: "Reward for paying last 3 bills on time",
              amountCents,
              code: generateMockCode("AMZ"),
              reason: "3 consecutive on-time payments",
            },
          });
          rewardCreated = reward;
        }
      }
    }

    res.json({
      bill: updatedBill,
      reward: rewardCreated,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || err });
  }
}

/**
 * Get user rewards
 */
export async function getUserRewards(req: Request, res: Response) {
  try {
    const userId  = req.userId;
    const rewards = await prisma.reward.findMany({
      where: { userId },
      orderBy: { generatedAt: "desc" },
    });
    res.json(rewards);
  } catch (err: any) {
    res.status(500).json({ error: err.message || err });
  }
}
