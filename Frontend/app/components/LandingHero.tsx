"use client";
import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import Navbar from "./Navbar";
import { WaitlistModal } from "./WaitlistModal";

export default function LandingHero() {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isWaitlistOpen, setIsWaitlistOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 0);
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <>
      <Navbar isScrolled={isScrolled} />

      <section className="h-screen -mt-[70px] pt-[80px] max-w-[1000px] mx-auto grid">
        <div
          className={`flex relative w-full h-full z-20 overflow-hidden rounded-t-4xl  border-b border-b-gray-200 ${
            isScrolled ? "" : "border-t border-red-600"
          }`}>
          <div className="flex flex-col p-4 pt-6 sm:pt-12 m-auto text-center xl:text-center">
            <h1 className="z-10 text-3xl sm:text-4xl xl:text-5xl mb-4 leading-tight block bg-linear-to-r from-orange-500 to-red-500 bg-clip-text text-transparent font-semibold">
              Avoid DeFi Liquidations
            </h1>

            <p className="flex w-full z-10 md:text-xl xl:text-2xl max-w-2xl 2xl:max-w-3xl text-gray-600 justify-center mx-auto leading-relaxed">
              Real time monitoring and Just-In-Time actions <br></br> to protect
              your positions.
            </p>
            <div className="z-10 flex flex-col sm:flex-row gap-4 justify-center items-center my-12">
              <button
                type="button"
                onClick={() => setIsWaitlistOpen(true)}
                className="border-from-orange-500 border-to-red-500 border-2 text-orange-600 hover:border-orange-400 hover:text-orange-400 hover:bg-orange-50/20 px-5 py-2 rounded-3xl font-semibold hover:from-red-700 hover:to-red-800 transition-all duration-300 flex items-center cursor-pointer">
                Join waitlist
                <svg
                  className="ml-2 w-5 h-5"
                  fill="currentColor"
                  viewBox="0 0 24 24">
                  <path d="M12 4l-1.41 1.41L16.17 11H4v2h12.17l-5.58 5.59L12 20l8-8z" />
                </svg>
              </button>
            </div>
            <Image
              src="/1111.png"
              alt="PULSAR Logo"
              width={1024}
              height={1024}
              sizes="(max-width: 768px) 336px, 400px"
              priority
              className="w-84 sm:w-84 xl:w-92 object-contain m-auto z-10 rounded-3xl "
            />

            <p className="z-10 text-lg font-bold bg-linear-to-r from-orange-500 to-red-500 bg-clip-text text-transparent my-6 leading-tight font-orbitron">
              powered by x402 Payments
            </p>
          </div>
        </div>
      </section>

      <WaitlistModal
        isOpen={isWaitlistOpen}
        onClose={() => setIsWaitlistOpen(false)}
      />
    </>
  );
}
