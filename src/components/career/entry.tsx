"use client";
import { Dashboard } from "../demo/dashboard";
import { CareerCenter } from "./center";
export function CareerHome() {
  return process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" ? <CareerCenter /> : <Dashboard />;
}
