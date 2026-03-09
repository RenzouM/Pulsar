"use client";
import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import Navbar from "./components/Navbar";

export default function Home() {
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 0);
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const features = [
    {
      icon: (
        <Image
          className="object-cover h-full w-full"
          src="/shield.jpg"
          alt="Instant Protection"
          width={1024}
          height={1024}
        />
      ),
      title: "Anticipatory Liquidation Defense",
      description:
        "Multi-Layer system triggers early alerts and actions to rescue positions before penalties are applied.",
    },
    {
      icon: (
        <Image
          className="object-cover h-full w-full"
          src="/vault.png"
          alt="x402 Integration"
          width={1024}
          height={1024}
        />
      ),
      title: "x402 Flexible Protection",
      description:
        "Choose between Manual Mode or fully autonomous Automatic Mode driven by Agent.",
    },
    {
      icon: (
        <Image
          className="object-cover h-full w-full"
          src="/progra.png"
          alt="Risk Management"
          width={1024}
          height={1024}
        />
      ),
      title: "Agentic Intelligence",
      description:
        "Agentic engine analyzes market contexts to select the optimal rescue strategy.",
    },
    {
      icon: (
        <Image
          className="object-cover h-full w-full"
          src="/bird.png"
          alt="DeFi Protection"
          width={1024}
          height={1024}
        />
      ),
      title: "Avalanche Ecosystem",
      description:
        "Seamless integration with leading Avalanche DeFi protocols including Aave v3 and more to come.",
    },
  ];

  const stats = [
    {
      number: "1.01",
      label: "HF Early Alert",
    },
    {
      number: "$5.00",
      label: "Manual Fee",
    },
    {
      number: "0.5%",
      label: "Auto Success Fee",
    },
    {
      number: "<1s",
      label: "On-Chain Radar",
    },
  ];

  return (
    <div className="bg-linear-to-br from-gray-50 to-gray-100 p-2 font-figtree">
      {/* Enhanced Navigation */}
      <Navbar isScrolled={isScrolled} />

      {/* Hero Section */}
      <section className="h-screen -mt-[70px] pt-[80px] max-w-[1000px] mx-auto grid">
        <div
          className={`flex relative w-full h-full z-20 overflow-hidden rounded-t-4xl  border-b border-b-gray-200 ${
            isScrolled ? "" : "border-t border-red-600"
          }`}>
          <div className="flex flex-col p-4 pt-12 m-auto text-center xl:text-center">
            <h1 className="z-10 text-2xl md:text-6xl lg:text-5xl text-gray-900 mb-4 leading-tight block bg-linear-to-r from-orange-500 to-red-500 bg-clip-text text-tmediumrent font-semibold">
              Avoid DeFi Liquidations
            </h1>

            <p className="flex w-full z-10 md:text-2xl max-w-2xl 2xl:max-w-3xl text-gray-600 justify-center mx-auto leading-relaxed">
              Real time monitoring and Just-In-Time actions <br></br> to protect
              your positions.
            </p>
            <div className="z-10 flex flex-col sm:flex-row gap-4 justify-center items-center my-12">
              <Link
                href="/dashboard"
                className="border-from-orange-500 border-to-red-500 border-2 text-orange-600 hover:border-orange-400 hover:text-orange-400 hover:bg-orange-50/20 px-5 py-2 rounded-3xl font-semibold hover:from-red-700 hover:to-red-800 transition-all duration-300 flex items-center">
                Launch App
                <svg
                  className="ml-2 w-5 h-5"
                  fill="currentColor"
                  viewBox="0 0 24 24">
                  <path d="M12 4l-1.41 1.41L16.17 11H4v2h12.17l-5.58 5.59L12 20l8-8z" />
                </svg>
              </Link>
            </div>
            <Image
              src="/12324.png"
              alt="PULSAR Logo"
              width={546}
              height={497}
              className="w-96 object-contain m-auto z-10 rounded-3xl "
            />

            <h1 className="z-10 text-lg font-bold bg-linear-to-r from-orange-500 to-red-500 bg-clip-text text-transparent my-6 leading-tight font-orbitron">
              powered by x402 Payments
            </h1>
          </div>
        </div>
      </section>

      {/* Stats Section */}
      <section className="py-24 rounded-[3rem] mt-12 mx-6 relative overflow-hidden">
        {/* Subtle decorative background - dots pattern */}
        <div className="absolute inset-0 bg-[radial-gradient(#e5e7eb_1px,transparent_1px)] opacity-30 pointer-events-none" />

        <div className="max-w-6xl mx-auto relative z-10">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 md:gap-8">
            {stats.map((stat, index) => (
              <div key={index} className="relative p-10 text-center">
                <div className="text-4xl md:text-5xl font-black bg-linear-to-br from-orange-600 to-red-700 bg-clip-text text-transparent mb-2 tracking-tighter">
                  {stat.number}
                </div>
                <div className="text-gray-400 font-bold text-[10px] uppercase tracking-widest">
                  {stat.label}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="py-24">
        <div className="max-w-[1000px] mx-auto px-4">
          <div className="text-center mb-20">
            <h2 className="text-4xl md:text-5xl font-bold text-gray-900 mb-8 tracking-tight">
              Liquidation Prevention as a Service
            </h2>
            <p className="text-xl text-gray-600 max-w-2xl mx-auto leading-relaxed">
              Pulsar protects your DeFi positions from liquidations using
              Anticipatory Liquidation Defense, combining multi-layer HF
              verification with Agent's predictive intelligence.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-8">
            {features.map((feature, index) => (
              <div
                key={index}
                className="flex flex-col sm:flex-row group relative bg-white/70 backdrop-blur-xl rounded-4xl  shadow-sm border border-white/20 hover:shadow-xl hover:shadow-gray-200/50 transition-all duration-500 hover:-translate-y-1 overflow-hidden">
                <div className="w-full h-full sm:max-w-[140px] rounded-4xl rounded-b-none sm:rounded-none flex items-center justify-center text-red-600  shadow-sm overflow-hidden">
                  {feature.icon}
                </div>
                <div className="grid relative z-10 p-10 overflow-hidden content-center">
                  <h3 className="text-2xl font-semibold text-gray-900 mb-4 tracking-tight z-10">
                    {feature.title}
                  </h3>
                  <p className="text-gray-600 leading-relaxed text-lg z-10">
                    {feature.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Protection System Section */}
      <section className="py-32 bg-linear-to-b from-white to-gray-50/50 rounded-[3rem] mt-12 mx-6 relative overflow-hidden">
        {/* Subtle decorative background - light orange glow */}
        <div className="absolute -top-24 -right-24 w-96 h-96 bg-orange-100/40 rounded-full blur-[100px] pointer-events-none" />

        <div className="max-w-7xl mx-auto px-6 relative z-10">
          <div className="text-center mb-24">
            <div className="inline-flex mb-8 items-center px-4 py-1.5 bg-orange-50 border border-orange-100 text-orange-600 rounded-full text-[10px] font-black uppercase tracking-widest">
              Security Protocol
            </div>
            <h2 className="text-4xl md:text-5xl font-black text-gray-900 mb-8 tracking-tighter">
              A New Standard <br></br> in Automated Security
            </h2>
            <p className="text-xl text-gray-500 max-w-2xl mx-auto leading-relaxed font-medium">
              Pulsar's multi-layered infrastructure shields your capital from
              liquidation risks through low-latency monitoring and x402
              execution.
            </p>
          </div>

          <div className="grid lg:grid-cols-12 gap-8">
            {/* Left Column - Main Features */}
            <div className="lg:col-span-7 flex flex-col gap-8 md:gap-16 md:py-16">
              {/* Instant Protection Card */}
              <div className="flex-1 relative overflow-hidden group p-8 bg-white/60  rounded-4xl border border-white hover:border-orange-200 transition-all duration-500 hover:shadow-2xl hover:shadow-orange-100/30">
                <div className="flex flex-col md:flex-row gap-6 items-start relative z-10">
                  <div className="w-20 h-20 shrink-0 bg-linear-to-br from-orange-50 to-white rounded-2xl flex items-center justify-center text-orange-600 border border-orange-200 shadow-sm group-hover:scale-110 transition-transform duration-500">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      className="w-10 h-10">
                      <path stroke="none" d="M0 0h24v24H0z" fill="none" />
                      <path d="M12 2c5.523 0 10 4.477 10 10a10 10 0 0 1 -19.995 .324l-.005 -.324l.004 -.28c.148 -5.393 4.566 -9.72 9.996 -9.72zm.01 13l-.127 .007a1 1 0 0 0 0 1.986l.117 .007l.127 -.007a1 1 0 0 0 0 -1.986l-.117 -.007zm-.01 -8a1 1 0 0 0 -.993 .883l-.007 .117v4l.007 .117a1 1 0 0 0 1.986 0l.007 -.117v-4l-.007 -.117a1 1 0 0 0 -.993 -.883z" />
                    </svg>
                  </div>
                  <div className="flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-3 mb-2">
                        <h3 className="text-xl sm:text-4xl font-black text-orange-600 tracking-tight">
                          Active Sentinel
                        </h3>
                        <div className="flex items-center gap-2">
                          <span className="relative flex h-3 w-3">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-3 w-3 bg-green-500"></span>
                          </span>
                        </div>
                      </div>
                      <p className="text-gray-500 text-base sm:text-lg leading-relaxed font-medium mb-4">
                        Continuous monitoring of position ratios with instant
                        triggers to prevent liquidations in real-time.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {["24/7 Radar", "Sub-Second Latency"].map((tag, i) => (
                        <div
                          key={i}
                          className="text-sm font-bold text-orange-600 bg-orange-50/50 px-2.5 py-1 rounded-4xl border border-orange-100">
                          {tag}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Agentic Defense Card */}
              <div className="flex-1 relative overflow-hidden group p-8 bg-white/60  rounded-4xl border border-white hover:border-red-200 transition-all duration-500 hover:shadow-2xl hover:shadow-red-50/30">
                <div className="flex flex-col md:flex-row gap-6 items-start relative z-10">
                  <div className="w-20 h-20 shrink-0 bg-linear-to-br from-red-50 to-white rounded-2xl flex items-center justify-center text-red-500 border border-red-100 shadow-sm group-hover:scale-110 transition-transform duration-500">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      className=" w-10 h-10">
                      <path stroke="none" d="M0 0h24v24H0z" fill="none" />
                      <path d="M10.04 4.305c2.195 -.667 4.615 -.224 6.36 1.176c1.386 1.108 2.188 2.686 2.252 4.34l.003 .212l.091 .003c2.3 .107 4.143 1.961 4.25 4.27l.004 .211c0 2.407 -1.885 4.372 -4.255 4.482l-.21 .005h-11.878l-.222 -.008c-2.94 -.11 -5.317 -2.399 -5.43 -5.263l-.005 -.216c0 -2.747 2.08 -5.01 4.784 -5.417l.114 -.016l.07 -.181c.663 -1.62 2.056 -2.906 3.829 -3.518l.244 -.08z" />
                    </svg>
                  </div>
                  <div className="flex-1 flex flex-col justify-between">
                    <div>
                      <h3 className="text-xl sm:text-4xl font-black text-red-500 tracking-tight mb-2">
                        Agentic Intelligence
                      </h3>
                      <p className="text-gray-500 text-base sm:text-lg leading-relaxed font-medium mb-4">
                        Agent Passports and MCP contexts empowers to evaluate
                        market conditions and select the optimal strategy.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {[
                        "MCP Context",
                        "Agent Passport",
                        "Session Keys",
                        "Non Custodial",
                      ].map((tag, i) => (
                        <div
                          key={i}
                          className="text-sm font-bold text-red-600 bg-orange-50/50 px-2.5 py-1 rounded-4xl border border-orange-100">
                          {tag}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
            {/* Right Column - x402 Feature (Tall Card) */}
            <div className="lg:col-span-5">
              <div className="h-full relative overflow-hidden group p-12 bg-white/80 backdrop-blur-3xl rounded-4xl border-2 border-orange-500 shadow-2xl shadow-orange-100/50 transition-all duration-500 hover:-translate-y-1">
                <div className="relative z-10 flex flex-col h-full">
                  <div className="p-4 bg-orange-500 rounded-3xl w-fit mb-10 shadow-lg shadow-orange-200">
                    <svg
                      className="w-10 h-10 text-white"
                      fill="currentColor"
                      viewBox="0 0 640 640">
                      <path d="M192 160L192 144C192 99.8 278 64 384 64C490 64 576 99.8 576 144L576 160C576 190.6 534.7 217.2 474 230.7C471.6 227.9 469.1 225.2 466.6 222.7C451.1 207.4 431.1 195.8 410.2 187.2C368.3 169.7 313.7 160.1 256 160.1C234.1 160.1 212.7 161.5 192.2 164.2C192 162.9 192 161.5 192 160.1zM496 417L496 370.8C511.1 366.9 525.3 362.3 538.2 356.9C551.4 351.4 564.3 344.7 576 336.6L576 352C576 378.8 544.5 402.5 496 417zM496 321L496 288C496 283.5 495.6 279.2 495 275C510.5 271.1 525 266.4 538.2 260.8C551.4 255.2 564.3 248.6 576 240.5L576 255.9C576 282.7 544.5 306.4 496 320.9zM64 304L64 288C64 243.8 150 208 256 208C362 208 448 243.8 448 288L448 304C448 348.2 362 384 256 384C150 384 64 348.2 64 304zM448 400C448 444.2 362 480 256 480C150 480 64 444.2 64 400L64 384.6C75.6 392.7 88.5 399.3 101.8 404.9C143.7 422.4 198.3 432 256 432C313.7 432 368.3 422.3 410.2 404.9C423.4 399.4 436.3 392.7 448 384.6L448 400zM448 480.6L448 496C448 540.2 362 576 256 576C150 576 64 540.2 64 496L64 480.6C75.6 488.7 88.5 495.3 101.8 500.9C143.7 518.4 198.3 528 256 528C313.7 528 368.3 518.3 410.2 500.9C423.4 495.4 436.3 488.7 448 480.6z" />
                    </svg>
                  </div>

                  <div className="space-y-6 flex-1">
                    <h3 className="text-4xl font-black tracking-tighter leading-[1.1] text-gray-900">
                      x402 <br />
                      <span className="text-orange-500 italic">Execution</span>
                    </h3>
                    <p className="text-gray-500 text-lg leading-relaxed font-medium">
                      Leverage Avalanche's native x402 protocol for flexible
                      programmable payments. Choose your preferred mode of
                      autonomous protection.
                    </p>

                    <ul className="space-y-5 pt-8">
                      {[
                        "Manual Mode ($5 flat fee)",
                        "Automatic Mode (0.5% success fee)",
                        "Zero Upfront Gas Costs",
                      ].map((item, i) => (
                        <li
                          key={i}
                          className="flex items-center space-x-3 text-sm font-bold text-gray-700">
                          <div className="w-5 h-5 bg-orange-100 rounded-full flex items-center justify-center shrink-0">
                            <svg
                              className="w-3 h-3 text-orange-600"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor">
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={3}
                                d="M5 13l4 4L19 7"
                              />
                            </svg>
                          </div>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-12 pt-12 border-t border-gray-100">
                    <div className="text-[10px] font-black uppercase tracking-[0.3em] text-gray-400 mb-2">
                      Developed for
                    </div>
                    <div className="text-2xl font-black italic text-red-600">
                      Avalanche Subnet
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Roadmap Section */}
      <section className="py-24 bg-linear-to-br from-gray-50/40 to-white/60 rounded-3xl mt-8">
        <div className="max-w-6xl mx-auto px-6 sm:px-8 lg:px-12">
          <div className="text-center mb-16">
            <h2 className="text-4xl md:text-5xl font-bold text-gray-900 mb-8 tracking-tight">
              Development Roadmap
            </h2>
            <p className="text-xl text-gray-600 max-w-2xl mx-auto leading-relaxed">
              Pulsar's dual-layer protection system combines real-time
              monitoring with predictive intelligence to prevent avoidable
              liquidations.
            </p>
          </div>

          <div className="grid lg:grid-cols-2 gap-12 items-center">
            {/* Content */}
            <div className="space-y-8">
              <div className="bg-white/70  rounded-4xl py-10 px-8 shadow-sm border border-white/20">
                <div className="flex items-center mb-8">
                  <div className="w-16 h-16 flex items-center justify-center text-white font-bold text-2xl mr-4">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="70"
                      height="70"
                      viewBox="0 0 1503 1504"
                      fill="none">
                      <rect
                        x="287"
                        y="258"
                        width="928"
                        height="844"
                        fill="white"
                      />
                      <path
                        fillRule="evenodd"
                        clipRule="evenodd"
                        d="M1502.5 752C1502.5 1166.77 1166.27 1503 751.5 1503C336.734 1503 0.5 1166.77 0.5 752C0.5 337.234 336.734 1 751.5 1C1166.27 1 1502.5 337.234 1502.5 752ZM538.688 1050.86H392.94C362.314 1050.86 347.186 1050.86 337.962 1044.96C327.999 1038.5 321.911 1027.8 321.173 1015.99C320.619 1005.11 328.184 991.822 343.312 965.255L703.182 330.935C718.495 303.999 726.243 290.531 736.021 285.55C746.537 280.2 759.083 280.2 769.599 285.55C779.377 290.531 787.126 303.999 802.438 330.935L876.42 460.079L876.797 460.738C893.336 489.635 901.723 504.289 905.385 519.669C909.443 536.458 909.443 554.169 905.385 570.958C901.695 586.455 893.393 601.215 876.604 630.549L687.573 964.702L687.084 965.558C670.436 994.693 661.999 1009.46 650.306 1020.6C637.576 1032.78 622.263 1041.63 605.474 1046.62C590.161 1050.86 573.004 1050.86 538.688 1050.86ZM906.75 1050.86H1115.59C1146.4 1050.86 1161.9 1050.86 1171.13 1044.78C1181.09 1038.32 1187.36 1027.43 1187.92 1015.63C1188.45 1005.1 1181.05 992.33 1166.55 967.307C1166.05 966.455 1165.55 965.588 1165.04 964.706L1060.43 785.75L1059.24 783.735C1044.54 758.877 1037.12 746.324 1027.59 741.472C1017.08 736.121 1004.71 736.121 994.199 741.472C984.605 746.453 976.857 759.552 961.544 785.934L857.306 964.891L856.949 965.507C841.69 991.847 834.064 1005.01 834.614 1015.81C835.352 1027.62 841.44 1038.5 851.402 1044.96C860.443 1050.86 875.94 1050.86 906.75 1050.86Z"
                        fill="#E84142"
                      />
                    </svg>
                  </div>
                  <div>
                    <h3 className="text-2xl font-bold text-gray-900 mb-2">
                      Phase 2: Build Games
                    </h3>
                    <p className="text-gray-600 text-lg">MVP + GTM</p>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center text-gray-600">
                    <svg
                      className="w-5 h-5 text-red-500 mr-3 shrink-0"
                      fill="currentColor"
                      viewBox="0 0 24 24">
                      <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
                    </svg>
                    <span className="text-base">
                      Integrate AI agents with Kite AI and Chainlink feeds
                    </span>
                  </div>
                  <div className="flex items-center text-gray-600">
                    <svg
                      className="w-5 h-5 text-red-500 mr-3 shrink-0"
                      fill="currentColor"
                      viewBox="0 0 24 24">
                      <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
                    </svg>
                    <span className="text-base">
                      Live deployment of the Pulsar MVP on Avalanche
                    </span>
                  </div>
                  <div className="flex items-center text-gray-600">
                    <svg
                      className="w-5 h-5 text-red-500 mr-3 shrink-0"
                      fill="currentColor"
                      viewBox="0 0 24 24">
                      <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
                    </svg>
                    <span className="text-base">
                      Execute GTM and marketing strategies for DeFi adoption
                    </span>
                  </div>
                </div>

                <div className="mt-8 p-6 bg-red-50 rounded-3xl border border-red-200/50">
                  <p className="text-gray-500  text-lg leading-relaxed">
                    &ldquo;Phase 2 is where Pulsar comes alive — integrating AI
                    agents with Kite AI and Chainlink data feeds, shipping the
                    MVP live on Avalanche, and executing GTM strategies to reach
                    real DeFi users.&rdquo;
                  </p>
                  <div className="mt-4 text-sm text-gray-600 font-medium">
                    - Pulsar Team
                  </div>
                </div>
              </div>
            </div>

            {/* Timeline */}
            <div className="relative">
              <div className="relative group">
                <div className="bg-white/80 backdrop-blur-sm rounded-4xl py-10 px-8 shadow-sm border border-white/20">
                  <div className="space-y-6">
                    <div className="text-start">
                      <h3 className="text-2xl font-semibold text-center text-gray-900 mb-8">
                        Development Phases
                      </h3>
                    </div>

                    {/* Phase Timeline */}
                    <div className="relative">
                      {/* Vertical connector line */}
                      <div className="absolute left-[19px] top-6 bottom-6 w-0.5 bg-linear-to-b from-orange-400 via-orange-200 to-gray-100 rounded-full" />

                      <div className="space-y-5">
                        {/* Phase 1 — Active */}
                        <div className="relative flex items-start space-x-4 p-4 rounded-4xl bg-linear-to-r from-orange-50 to-amber-50 border border-orange-200/60 shadow-sm shadow-orange-100">
                          <div className="relative z-10 w-10 h-10 shrink-0 bg-linear-to-br from-orange-400 to-red-500 rounded-full flex items-center justify-center shadow-md shadow-orange-200">
                            <svg
                              className="w-5 h-5 text-white"
                              fill="currentColor"
                              viewBox="0 0 24 24">
                              <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
                            </svg>
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-gray-900">
                                Avalanche Hackathon 🏆
                              </span>
                              <span className="inline-flex items-center gap-1 text-xs font-semibold bg-yellow-500 text-white px-2 py-0.5 rounded-full">
                                <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                                Won
                              </span>
                            </div>
                            <div className="text-sm text-orange-600 font-medium mt-0.5">
                              x402 Payments
                            </div>
                          </div>
                        </div>

                        {/* Phase 2 — Building */}
                        <div className="relative flex items-start space-x-4 p-4 rounded-4xl bg-linear-to-r from-red-100 to-red-50 border border-red-200/60 shadow-sm shadow-red-100">
                          <div className="relative z-10 w-10 h-10 shrink-0 bg-linear-to-br from-red-500 to-red-500 rounded-full flex items-center justify-center shadow-md shadow-red-200">
                            <svg
                              className="w-5 h-5 text-white"
                              fill="currentColor"
                              viewBox="0 0 24 24">
                              <path d="M13.49 5.48c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm-3.6 13.9l1-4.4 2.1 2v6h2v-7.5l-2.1-2 .6-3c1.3 1.5 3.3 2.5 5.5 2.5v-2c-1.9 0-3.5-1-4.3-2.4l-1-1.6c-.4-.6-1-1-1.7-1-.3 0-.5.1-.8.1l-5.2 2.2v4.7h2v-3.4l1.8-.7-1.6 8.1-4.9-1-.4 2 7 1.4z" />
                            </svg>
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-gray-900">
                                Build Games
                              </span>
                              <span className="inline-flex items-center gap-1 text-xs font-semibold bg-red-500 text-white px-2 py-0.5 rounded-full">
                                <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                                Building
                              </span>
                            </div>
                            <div className="text-sm text-red-600 font-medium mt-0.5">
                              In Progress
                            </div>
                          </div>
                        </div>

                        {/* Phase 3 */}
                        <div className="relative flex items-start space-x-4 p-4 rounded-4xl border border-gray-100 bg-white/60 hover:bg-white/90 transition-colors duration-200">
                          <div className="relative z-10 w-10 h-10 shrink-0 bg-white border-2 border-gray-200 rounded-full flex items-center justify-center">
                            <span className="text-sm font-bold text-gray-400">
                              3
                            </span>
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-gray-700">
                                Subnet
                              </span>
                              <span className="text-xs font-medium bg-purple-100 text-purple-600 px-2 py-0.5 rounded-full">
                                Planned
                              </span>
                            </div>
                            <div className="text-sm text-gray-500 mt-0.5">
                              Deploying on Avalanche L1
                            </div>
                          </div>
                        </div>

                        {/* Phase 4 */}
                        <div className="relative flex items-start space-x-4 p-4 rounded-4xl border border-gray-100 bg-white/60 hover:bg-white/90 transition-colors duration-200">
                          <div className="relative z-10 w-10 h-10 shrink-0 bg-white border-2 border-gray-200 rounded-full flex items-center justify-center">
                            <span className="text-sm font-bold text-gray-400">
                              4
                            </span>
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-gray-700">
                                Protocol Expansion
                              </span>
                              <span className="text-xs font-medium bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full">
                                Future
                              </span>
                            </div>
                            <div className="text-sm text-gray-500 mt-0.5">
                              Multi-Protocol Support
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Protection Features Section */}
      <section className="py-32 mt-12 relative overflow-hidden">
        {/* Background Elements - Tech feel */}
        <div className="absolute inset-0 " />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[600px] bg-orange-100/30 rounded-full blur-[120px] pointer-events-none" />

        <div className="max-w-6xl mx-auto px-6 lg:px-12 relative z-10">
          <div className="grid lg:grid-cols-2 gap-20 items-center">
            {/* Left Content */}
            <div className="space-y-10">
              <div className="space-y-6">
                <div className="inline-flex items-center px-4 py-1.5 bg-green-50 border border-green-200 text-green-600 rounded-full font-thin text-xs uppercase">
                  <span className="w-2 h-2 bg-green-500 rounded-full mr-2 animate-pulse shadow-[0_0_8px_rgba(249,115,22,0.8)]"></span>
                  Multi-Strategy Execution
                </div>
                <h2 className="text-4xl md:text-5xl font-bold text-gray-900 leading-[1.1] tracking-tight">
                  Agentic-Predictive <br></br> Intelligence
                </h2>
                <p className="text-xl text-gray-600 max-w-xl leading-relaxed">
                  Pulsar employs multiple strategies (like Collateral Boost,
                  Flashloan Deleverage, and Maverick Chaser). Agent evaluates
                  market momentum to select the optimal path.
                </p>
              </div>

              {/* Feature Grid */}
              <div className="grid sm:grid-cols-2 gap-6">
                {[
                  {
                    title: "Real-time Monitoring",
                    desc: "Low-latency position tracking",
                  },
                  {
                    title: "x402 Automation",
                    desc: "Programmable safety triggers",
                  },
                  {
                    title: "Predictive Alpha",
                    desc: "ML-driven risk forecasting",
                  },
                  { title: "Non-Custodial", desc: "You maintain full control" },
                ].map((item, i) => (
                  <div
                    key={i}
                    className="flex items-start space-x-4 p-4 rounded-4xl bg-white/40 border border-white/60 hover:border-orange-200 transition-colors">
                    <div className="w-6 h-6 bg-orange-500 rounded-full flex items-center justify-center shrink-0 mt-1 shadow-lg shadow-orange-200">
                      <svg
                        className="w-3.5 h-3.5 text-white"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor">
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={3}
                          d="M5 13l4 4L19 7"
                        />
                      </svg>
                    </div>
                    <div>
                      <h4 className="font-bold text-gray-900">{item.title}</h4>
                      <p className="text-sm text-gray-500">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>

              {/* CTA Buttons */}
              <div className="flex flex-col sm:flex-row gap-5 pt-4">
                <button className="group relative overflow-hidden bg-orange-500 text-white px-8 py-4 rounded-4xl text-lg font-bold transition-all hover:scale-105 active:scale-95 shadow-xl hover:shadow-gray-200/50 cursor-pointer">
                  <div className="absolute inset-0 bg-linear-to-r from-orange-500 to-red-600 opacity-0 group-hover:opacity-100 transition-opacity" />
                  <span className="relative flex items-center justify-center">
                    Activate Protection
                    <svg
                      className="w-5 h-5 ml-2 transform group-hover:translate-x-1 transition-transform"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2.5}
                        d="M17 8l4 4m0 0l-4 4m4-4H3"
                      />
                    </svg>
                  </span>
                </button>
                <button className="group border-2 border-gray-200 bg-white text-gray-700 px-8 py-4 rounded-4xl text-lg font-bold hover:border-orange-500 hover:text-orange-600 transition-all hover:scale-105 active:scale-95 cursor-pointer">
                  See Architecture
                </button>
              </div>
            </div>

            {/* Right Content - Visual Dashboard */}
            <div className="relative">
              {/* Decorative rings */}
              <div className="absolute -inset-10 border border-gray-100 opacity-50" />
              <div className="absolute -inset-20 border border-dashed border-gray-100 opacity-30" />

              <div className="relative z-10 bg-white rounded-[2.5rem] p-1 border border-gray-100 shadow-2xl">
                <div className="bg-linear-to-b from-gray-50 to-white rounded-[2.3rem] p-8">
                  <div className="flex justify-between items-center mb-10">
                    <div>
                      <h3 className="text-xl font-bold text-gray-900">
                        Health Guard
                      </h3>
                      <p className="text-sm text-gray-500">
                        Live position monitor
                      </p>
                    </div>
                    <div className="px-3 py-1 bg-green-100 text-green-700 text-xs font-bold rounded-full border border-green-200">
                      SECURED
                    </div>
                  </div>

                  {/* Health Factor Ring */}
                  <div className="relative w-48 h-48 mx-auto mb-10">
                    <svg className="w-full h-full transform -rotate-90">
                      <circle
                        cx="96"
                        cy="96"
                        r="88"
                        stroke="currentColor"
                        strokeWidth="12"
                        fill="transparent"
                        className="text-gray-100"
                      />
                      <circle
                        cx="96"
                        cy="96"
                        r="88"
                        stroke="currentColor"
                        strokeWidth="12"
                        fill="transparent"
                        strokeDasharray="552.9"
                        strokeDashoffset="110"
                        className="text-orange-500"
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                      <span className="text-4xl font-black text-gray-900 leading-none">
                        1.82
                      </span>
                      <span className="text-xs font-extrabold text-orange-600 uppercase tracking-tighter mt-1">
                        Health Factor
                      </span>
                    </div>
                  </div>

                  {/* Protection Stats */}
                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm group hover:border-orange-200 transition-colors">
                      <div className="text-2xl font-black text-orange-600">
                        1.01
                      </div>
                      <div className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-1">
                        Trigger HF
                      </div>
                    </div>
                    <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm group hover:border-green-200 transition-colors">
                      <div className="text-lg font-black text-gray-900 italic">
                        $5.00{" "}
                        <span className="text-gray-400 font-normal">flat</span>
                      </div>
                      <div className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-1">
                        Manual Fee
                      </div>
                    </div>
                  </div>

                  <div className="mt-8 pt-8 border-t border-gray-50">
                    <div className="flex items-center justify-between p-4 bg-orange-50/50 rounded-3xl border border-orange-100/50">
                      <div className="flex items-center space-x-3">
                        <div className="w-8 h-8 bg-orange-500 rounded-lg flex items-center justify-center text-white font-bold text-sm">
                          P
                        </div>
                        <span className="text-sm font-bold text-gray-800">
                          x402 Liquidity Reserved
                        </span>
                      </div>
                      <span className="text-sm font-black text-orange-600">
                        $4,500.00
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Floaties */}
              <div className="absolute top-20 z-10 -right-4 p-4 bg-white rounded-2xl shadow-xl border border-gray-100 animate-bounce-slow">
                <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 rounded-full bg-green-100 flex items-center justify-center text-green-600">
                    <svg
                      className="w-6 h-6"
                      fill="currentColor"
                      viewBox="0 0 24 24">
                      <path d="M12 2L4.5 20.29l.71.71L12 18l6.79 3 .71-.71L12 2z" />
                    </svg>
                  </div>
                  <div>
                    <div className="text-xs font-bold text-gray-400">
                      Position
                    </div>
                    <div className="text-sm font-black text-gray-900">
                      AVAX/USDC
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Technology Partners Section */}
      <section
        id="security"
        className="py-20 mb-12 max-w-[1000px] mt-12 mx-auto relative overflow-hidden">
        <div className="max-w-7xl mx-auto px-6 sm:px-8 lg:px-12 relative z-10">
          <div className="bg-white/20 backdrop-blur-xl border border-white/60 shadow-2xl shadow-gray-100/40 rounded-4xl p-10 md:p-14 transition-all duration-500 hover:shadow-gray-200/60 relative overflow-hidden group/container">
            <div className="absolute inset-0  group-hover/container:opacity-100 transition-opacity duration-700 pointer-events-none" />

            <p className="text-center text-xs md:text-sm font-black text-gray-400 uppercase tracking-[0.4em] mb-12 relative z-10">
              Powered By Industry Leaders
            </p>

            <div className="flex flex-col sm:flex-row flex-wrap justify-center items-center gap-8 md:gap-10 relative z-10">
              {[
                {
                  name: "Avalanche",
                  url: "https://www.avax.network/",
                  icon: "/avalanche.png",
                  hoverStyles: "hover:shadow-red-100 hover:border-red-200",
                },
                {
                  name: "Aave",
                  url: "https://aave.com/",
                  icon: "/aave.png",
                  hoverStyles:
                    "hover:shadow-purple-100 hover:border-purple-200",
                },
                {
                  name: "Kite AI",
                  url: "https://gokite.ai/",
                  icon: "/kiteai.png",
                  hoverStyles:
                    "hover:shadow-orange-100 hover:border-orange-200",
                },
                {
                  name: "Chainlink",
                  url: "https://chain.link",
                  icon: "/chainlink.png",
                  hoverStyles: "hover:shadow-blue-100 hover:border-blue-200",
                },
              ].map((partner, i) => (
                <a
                  key={i}
                  href={partner.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`group flex items-center justify-center p-6 rounded-4xl transition-all duration-500 hover:-translate-y-2 hover:shadow-2xl hover:bg-white w-full sm:w-auto min-w-[160px] ${partner.hoverStyles}`}>
                  <img
                    src={partner.icon}
                    alt={partner.name}
                    className="h-12 md:h-16 w-auto opacity-70 group-hover:opacity-100 filter grayscale group-hover:grayscale-0 transition-all duration-500"
                  />
                </a>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-32 relative overflow-hidden rounded-t-4xl max-w-[1000px] mx-auto border-b-4 border-gray-300">
        {/* Background Elements */}
        <div className="absolute inset-0  bg-orange-500"></div>

        <div className="max-w-4xl mx-auto text-center px-4 sm:px-6 lg:px-8 relative z-10">
          <h2 className="text-5xl md:text-6xl font-bold text-white mb-8 leading-tight">
            Protect Your Assets with{" "}
            <span className="bg-linear-to-r from-white via-orange-50 to-white bg-clip-text text-transparent">
              Pulsar
            </span>
          </h2>
          <p className="text-xl text-orange-100 mb-12 leading-relaxed max-w-3xl mx-auto">
            Join Pulsar and secure your DeFi positions with our intelligent
            liquidation protection. Prevent losses before they happen with our
            real-time monitoring and x402 programmable payments.
          </p>
          <div className="flex flex-col sm:flex-row gap-6 justify-center">
            <Link
              href="/protect"
              className="group bg-white/90 backdrop-blur-sm text-orange-600 px-6 py-3 rounded-4xl text-lg font-semibold hover:bg-white transition-all duration-300 transform hover:scale-105 shadow-xl hover:shadow-2xl border border-white/20 cursor-pointer">
              <span className="flex items-center justify-center">
                Start Protecting Now
                <svg
                  className="w-5 h-5 ml-2 transform group-hover:translate-x-1 transition-transform duration-300"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M13 7l5 5m0 0l-5 5m5-5H6"
                  />
                </svg>
              </span>
            </Link>
            <Link
              href="/how-it-works"
              className="group border-2 border-white/30 text-white px-6 py-3 rounded-4xl text-lg font-semibold hover:bg-white/10 transition-all duration-300 transform hover:scale-105 cursor-pointer">
              <span className="flex items-center justify-center">
                See How It Works
                <svg
                  className="w-5 h-5 ml-2 transform group-hover:translate-x-1 transition-transform duration-300"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
              </span>
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="relative overflow-hidden rounded-b-4xl max-w-[1000px] mx-auto ">
        {/* Background Elements */}
        <div className="absolute inset-0 "></div>

        <div className="relative z-10 py-24">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid md:grid-cols-4 gap-12">
              {/* Brand Section */}
              <div className="group">
                <div className="flex items-center space-x-4 mb-6">
                  <Link href="/" className="flex flex-col">
                    <span className="font-orbitron flex items-center space-x-4 text-xl font-black w-52 text-gray-700">
                      PULSAR
                    </span>
                  </Link>
                </div>
                <p className="text-gray-400 leading-relaxed text-lg">
                  Intelligent liquidation protection powered by x402
                  programmable payments. Securing your DeFi positions 24/7.
                </p>
                <div className="flex space-x-4 mt-6">
                  <a
                    href="https://twitter.com"
                    className="text-gray-400 hover:text-white transition-colors">
                    <span className="sr-only">Twitter</span>
                    <svg
                      className="h-6 w-6"
                      fill="currentColor"
                      viewBox="0 0 24 24">
                      <path d="M8.29 20.251c7.547 0 11.675-6.253 11.675-11.675 0-.178 0-.355-.012-.53A8.348 8.348 0 0022 5.92a8.19 8.19 0 01-2.357.646 4.118 4.118 0 001.804-2.27 8.224 8.224 0 01-2.605.996 4.107 4.107 0 00-6.993 3.743 11.65 11.65 0 01-8.457-4.287 4.106 4.106 0 001.27 5.477A4.072 4.072 0 012.8 9.713v.052a4.105 4.105 0 003.292 4.022 4.095 4.095 0 01-1.853.07 4.108 4.108 0 003.834 2.85A8.233 8.233 0 012 18.407a11.616 11.616 0 006.29 1.84" />
                    </svg>
                  </a>
                  <a
                    href="https://github.com"
                    className="text-gray-400 hover:text-white transition-colors">
                    <span className="sr-only">GitHub</span>
                    <svg
                      className="h-6 w-6"
                      fill="currentColor"
                      viewBox="0 0 24 24">
                      <path
                        fillRule="evenodd"
                        d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.578.688.48A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
                        clipRule="evenodd"
                      />
                    </svg>
                  </a>
                  <a
                    href="https://discord.com"
                    className="text-gray-400 hover:text-white transition-colors">
                    <span className="sr-only">Discord</span>
                    <svg
                      className="h-6 w-6"
                      fill="currentColor"
                      viewBox="0 0 24 24">
                      <path d="M20.317 4.37a19.791 19.791 0 00-4.885-1.515.074.074 0 00-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 00-5.487 0 12.64 12.64 0 00-.617-1.25.077.077 0 00-.079-.037A19.736 19.736 0 003.677 4.37a.07.07 0 00-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 00.031.057 19.9 19.9 0 005.993 3.03.078.078 0 00.084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 00-.041-.1 13.107 13.107 0 01-1.872-.892.077.077 0 01-.008-.128 10.2 10.2 0 00.372-.292.074.074 0 01.077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 01.078.01c.12.098.246.198.373.292a.077.077 0 01-.006.127 12.299 12.299 0 01-1.873.892.077.077 0 00-.041.1c.36.698.772 1.362 1.225 1.993a.076.076 0 00.084.028 19.84 19.84 0 006.002-3.03.077.077 0 00.032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 00-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.182 0-2.157-1.085-2.157-2.419 0-1.333.957-2.419 2.157-2.419 1.21 0 2.177 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
                    </svg>
                  </a>
                </div>
              </div>

              {/* Quick Links */}
              <div>
                <h3 className="text-gray-600 text-lg font-semibold mb-6">
                  Product
                </h3>
                <ul className="space-y-3">
                  <li>
                    <a
                      href="/features"
                      className="text-gray-400 hover:text-gray-800 transition-colors">
                      Features
                    </a>
                  </li>
                  <li>
                    <a
                      href="/how-it-works"
                      className="text-gray-400 hover:text-gray-800 transition-colors">
                      How It Works
                    </a>
                  </li>
                  <li>
                    <a
                      href="/security"
                      className="text-gray-400 hover:text-gray-800 transition-colors">
                      Security
                    </a>
                  </li>
                </ul>
              </div>

              {/* Resources */}
              <div>
                <h3 className="text-gray-600 text-lg font-semibold mb-6">
                  Resources
                </h3>
                <ul className="space-y-3">
                  <li>
                    <a
                      href="/docs"
                      className="text-gray-400 hover:text-gray-800 transition-colors">
                      Documentation
                    </a>
                  </li>
                  <li>
                    <a
                      href="/blog"
                      className="text-gray-400 hover:text-gray-800 transition-colors">
                      Blog
                    </a>
                  </li>
                  <li>
                    <a
                      href="/status"
                      className="text-gray-400 hover:text-gray-800 transition-colors">
                      Status
                    </a>
                  </li>
                </ul>
              </div>
              {/* Company */}
              <div>
                <h3 className="text-gray-600 text-lg font-semibold mb-6">
                  Company
                </h3>
                <ul className="space-y-3">
                  <li>
                    <a
                      href="/about"
                      className="text-gray-400 hover:text-gray-800 transition-colors">
                      About Us
                    </a>
                  </li>
                  <li>
                    <a
                      href="/contact"
                      className="text-gray-400 hover:text-gray-800 transition-colors">
                      Contact
                    </a>
                  </li>
                </ul>
              </div>
            </div>

            <div className="border-t border-gray-700 mt-16 pt-8 flex flex-col md:flex-row justify-between items-center">
              <p className="text-gray-400 text-sm">
                &copy; {new Date().getFullYear()} Pulsar Protocol. All rights
                reserved.
              </p>
              <div className="flex space-x-6 mt-4 md:mt-0">
                <a
                  href="/privacy"
                  className="text-gray-400 hover:text-gray-800 text-sm">
                  Privacy Policy
                </a>
                <a
                  href="/terms"
                  className="text-gray-400 hover:text-gray-800 text-sm">
                  Terms of Service
                </a>
                <a
                  href="/cookies"
                  className="text-gray-400 hover:text-gray-800 text-sm">
                  Cookies
                </a>
              </div>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
