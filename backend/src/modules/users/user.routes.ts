import { Router } from "express";

import { authMiddleware } from "../../middlewares/auth.middleware";
import { roleMiddleware } from "../../middlewares/role.middleware";

import {
  createUserController,
  bootstrapUserController,
  changeOwnPasswordController,
  deleteUserController,
  findAllUsersController,
  findUserByIdController,
  meController,
  updateUserController
} from "./user.controller";

const userRoutes = Router();

userRoutes.post("/bootstrap", bootstrapUserController);

userRoutes.use(authMiddleware);

// Qualquer perfil autenticado vê os próprios dados e pode trocar a própria senha.
userRoutes.get("/me", meController);
userRoutes.put("/me/password", changeOwnPasswordController);

userRoutes.use(roleMiddleware("admin"));

userRoutes.post("/", createUserController);
userRoutes.get("/", findAllUsersController);
userRoutes.get("/:id", findUserByIdController);
userRoutes.put("/:id", updateUserController);
userRoutes.delete("/:id", deleteUserController);

export default userRoutes;