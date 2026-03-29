import { Router } from "express";
import { upload } from "../middlewares/multer.middleware.js";
import {
  registerUser,
  loginUser,
  logoutUser,
  changeCurrentPassword,
  refreshAccessToken,
  getCurrentUser,
  updateAccountDetails,
  changeAvatar,
  changeCoverImage,
  getUserChannelProfile,
  getWatchHistory,
} from "../controllers/user.controller.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";

const router = Router();

router.route("/register").post(
  upload.fields([
    { name: "avatar", maxCount: 1 },
    { name: "coverImage", maxCount: 1 },
  ]),
  registerUser,
);

router.route("/login").post(loginUser);

router.route("/logout").post(verifyJWT, logoutUser);
router.route("/updatePassword").post(verifyJWT, changeCurrentPassword);
router.route("/refreshToken").post(verifyJWT, refreshAccessToken);
router.route("/getUser").post(verifyJWT, getCurrentUser);
router.route("/update-details").patch(verifyJWT, updateAccountDetails);

router
  .route("/updateavatar")
  .patch(verifyJWT, upload.single("avatar"), changeAvatar);

router
  .route("/updatecoverimage")
  .patch(verifyJWT, upload.single("coverImage"), changeCoverImage);

router.route("/channel/:username").get(verifyJWT, getUserChannelProfile);
router.route("/watchhistory").get(verifyJWT, getWatchHistory);

export default router;
