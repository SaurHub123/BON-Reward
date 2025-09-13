import { Router } from "express";
import {
  createUser,
  loginUser,
  createBill,
  getUserBills,
  payBill,
  getUserRewards,
} from "../controller/mainController";

const router = Router();

router.post("/users", createUser);   
router.post("/login", loginUser);    

router.post("/bills", createBill);
router.get("/users/bills", getUserBills);
router.post("/bills/:billId/pay", payBill);
router.get("/users/rewards", getUserRewards);

export default router;
