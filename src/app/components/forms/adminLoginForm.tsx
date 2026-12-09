"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FaEye, FaEyeSlash } from "react-icons/fa";
import { useForm } from "react-hook-form";
import { loginValidation } from "@/validation/register.schema";
import { zodResolver } from "@hookform/resolvers/zod";
import toast from "react-hot-toast";
import LoadingSvg from "../loader/loadingSvg";
import { adminGoogleLogin, adminLogin, adminLoginWithToken } from "@/api/admin.js";
import GoogleButton, { OrDivider } from "../google/googleButton";
import { apiErrorMessage } from "@/api/config";
import { offerToSavePassword } from "./savePassword";

const AdminLoginForm = () => {
  const router = useRouter();
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(loginValidation),
  });

  // Admin logged in on the user site gets sent here as /admin/login#token=...
  useEffect(() => {
    const token = new URLSearchParams(window.location.hash.slice(1)).get(
      "token",
    );
    if (!token) return;

    // Remove the token from the address bar and history right away
    window.history.replaceState(null, "", window.location.pathname);

    setLoading(true);
    adminLoginWithToken(token)
      .then(() => {
        toast.success("Admin Login Successful!");
        router.replace("/admin/dashboard");
      })
      .catch((err: any) => {
        toast.error(apiErrorMessage(err, "Login Failed"));
        setLoading(false);
      });
  }, [router]);

  async function submitForm(data: any) {
    setLoading(true);
    try {
      await adminLogin(data);
      await offerToSavePassword(data.phone, data.password);
      toast.success("Admin Login Successful!");
      router.push("/admin/dashboard");
    } catch (err: any) {
      toast.error(apiErrorMessage(err, "Login Failed"));
    } finally {
      setLoading(false);
    }
  }

  const onGoogle = useCallback(
    async (credential: string) => {
      setLoading(true);
      try {
        await adminGoogleLogin(credential);
        toast.success("Admin Login Successful!");
        router.push("/admin/dashboard");
      } catch (err: any) {
        toast.error(apiErrorMessage(err, "Login Failed"));
        setLoading(false);
      }
    },
    [router],
  );

  return (
    <>
      <form className="login-form" onSubmit={handleSubmit(submitForm)}>
        {/* Username */}
        <div className="form-group mb-4">
          <input
            type="text"
            placeholder="Enter phone number or email"
            className="form-control"
            autoComplete="username"
            {...register("phone")}
          />
          {errors.phone && (
            <p className="text-red text-sm mt-1">{errors.phone.message}</p>
          )}
        </div>

        {/* Password */}
        <div className="form-group mb-4">
          <div className="relative">
            <input
              type={`${show ? "text" : "password"}`}
              placeholder="Enter password"
              className="form-control"
              autoComplete="current-password"
              {...register("password")}
            />
            {show ? (
              <FaEye
                className="absolute right-3 top-1/2 -translate-y-1/2 text-black/60 text-xl cursor-pointer"
                onClick={() => setShow(!show)}
              />
            ) : (
              <FaEyeSlash
                className="absolute right-3 top-1/2 -translate-y-1/2 text-black/60 text-xl cursor-pointer"
                onClick={() => setShow(!show)}
              />
            )}
          </div>
          {errors.password && (
            <p className="text-red text-sm mt-1">{errors.password.message}</p>
          )}
        </div>

        {/* Submit */}
        <button
          className="btn btn-primary w-full flex gap-2 items-center"
          disabled={loading}
        >
          {loading ? (
            <>
              Submitting <LoadingSvg />
            </>
          ) : (
            "Login"
          )}
        </button>
      </form>
      <OrDivider />
      <GoogleButton onCredential={onGoogle} disabled={loading} />
      {/* <div className="pt-5 pb-1 text-center">
        <div className="text-end mb-3">
          <Link
            className="text-sm underline hover:no-underline"
            href={"/client/forgot-password"}
          >
            Forgot Password
          </Link>
        </div>{" "}
        <p className="mb-0 max-sm:text-sm">
          Don't have an account? <Link href="/register">Register</Link>
        </p>
      </div> */}
    </>
  );
};

export default AdminLoginForm;
