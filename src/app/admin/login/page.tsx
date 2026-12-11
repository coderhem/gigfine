"use client";
import AdminLoginForm from "../../components/forms/adminLoginForm";
import AuthShell from "@/app/components/ui/authShell";
import { HiShieldCheck } from "react-icons/hi";

const AdminLogin = () => (
  <AuthShell
    subtitle="Admin panel"
    icon={<HiShieldCheck />}
    title="Admin Portal"
    lead="Sign in to manage users, reports and businesses"
  >
    <AdminLoginForm />
  </AuthShell>
);

export default AdminLogin;
