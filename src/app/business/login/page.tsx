"use client";
import { businessLoginWithToken } from "@/api/business";
import { apiErrorMessage } from "@/api/config";
import LoginForm from "@/app/components/forms/loginForm";
import LoadingSvg from "@/app/components/loader/loadingSvg";
import { setUser } from "@/redux/auth/authSlice";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { useDispatch } from "react-redux";
import AuthShell from "@/app/components/ui/authShell";
import { FaBriefcase } from "react-icons/fa";

const BusinessLogin = () => {
  const router = useRouter();
  const dispatch = useDispatch();
  const [handingOver, setHandingOver] = useState(false);

  // A business that logged in on the main site arrives as /business/login#token=...
  useEffect(() => {
    const token = new URLSearchParams(window.location.hash.slice(1)).get("token");
    if (!token) return;

    // Remove the token from the address bar and history right away
    window.history.replaceState(null, "", window.location.pathname);

    setHandingOver(true);
    businessLoginWithToken(token)
      .then((user) => {
        dispatch(setUser(user));
        router.replace("/business");
      })
      .catch((err) => {
        toast.error(apiErrorMessage(err, "Login failed"));
        setHandingOver(false);
      });
  }, [dispatch, router]);

  if (handingOver) {
    return <LoadingSvg className="absolute left-1/2 top-1/2 -translate-1/2 size-20" />;
  }

  return (
    <AuthShell
      subtitle="Business panel"
      icon={<FaBriefcase />}
      title="Business Login"
      lead="Reports, service orders and bills for your business"
    >
      <LoginForm variant="business" />
    </AuthShell>
  );
};

export default BusinessLogin;
