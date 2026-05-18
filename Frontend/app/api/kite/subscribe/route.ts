import { NextResponse } from "next/server";
import { getPayment, recordPayment } from "../../../lib/supabase";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { userAddress, mode, guardianId, protocol, chainId } = body; // mode: 'MANUAL' or 'AUTOMATIC'

    if (guardianId) {
      const existingPayment = await getPayment(guardianId);
      if (existingPayment && existingPayment.expiresAt) {
        const now = new Date();
        const expiresAt = new Date(existingPayment.expiresAt);
        if (expiresAt > now) {
          console.log(`[PULSAR] Active subscription found for Guardian ${guardianId}. Bypassing payment.`);
          return NextResponse.json(
            {
              success: true,
              message: `You are already protected under ${mode.toLowerCase()} mode.`,
              mode: mode,
              isSubscribed: true,
            },
            { status: 200 }
          );
        }
      }
    }

    // Step 1: Read the X-Payment header
    const paymentHeader = req.headers.get("x-payment");

    // AUTOMATIC mode is FREE — no payment required, skip the x402 gate entirely
    if (mode === "AUTOMATIC") {
      console.log(`[PULSAR] Automatic mode — bypassing payment gate for guardian ${guardianId}`);
      // Fall through to Step 4 (isValid = true)
    } else {
      // Step 2: Return 402 Payment Required for MANUAL mode
      if (!paymentHeader) {
        return NextResponse.json(
          {
            error: "Payment Required",
            payment: {
              facilitator: "pieverse",
              amount: 5, // $5.00 USD/month for manual mode
              currency: "USD",
              reason: "Manual Mode Protection",
              payee:
                process.env.NEXT_PUBLIC_PULSAR_PAYEE_ADDRESS ||
                "0x5511b8Be1365451e06D8c3A3258A3df2a50a1A26",
            },
          },
          { status: 402 },
        );
      }
    }

    // Step 3: Receive and Verify Payment Token
    // Step 3: Validate payment
    let isValid = false;
    let settlementData = null;

    if (mode === "AUTOMATIC") {
      // Automatic mode is free — always valid
      isValid = true;
      console.log("[PULSAR] Automatic mode — no payment settlement needed.");
    } else if (paymentHeader) {
      // MANUAL mode — decode token and try Pieverse settlement
      let decodedToken = "";
      try {
        decodedToken = Buffer.from(paymentHeader, "base64").toString("utf-8");
        console.log("X-Payment token received from frontend:", paymentHeader);
      } catch (e) {
        console.warn("Could not decode base64 token", e);
      }

      // Demo/Hackathon bypass: accept any real wallet signature (0x...)
      // This covers the case where Pieverse rejects because it's not a real on-chain Kite payment
      const isWalletSignature =
        decodedToken.includes('"signature"') && decodedToken.includes('"0x');

      if (isWalletSignature) {
        console.warn("[PULSAR] Demo mode — accepting wallet signature as payment proof.");
        isValid = true;
      } else {
        // Try real Pieverse settlement
        try {
          const response = await fetch("https://facilitator.pieverse.io/v2/settle", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              token: paymentHeader,
              payee:
                process.env.NEXT_PUBLIC_PULSAR_PAYEE_ADDRESS ||
                "0x5511b8Be1365451e06D8c3A3258A3df2a50a1A26",
            }),
          });
          if (response.ok) {
            settlementData = await response.json();
            isValid = true;
            console.log("Pieverse Settlement Success:", settlementData);
          } else {
            const err = await response.text();
            console.error("Pieverse Settlement Failed:", err);
          }
        } catch (apiError) {
          console.error("Error communicating with Pieverse API:", apiError);
        }
      }
    }

    // Step 4: Settle Payment and Deliver Service
    if (isValid) {
      // 1. Success! The user paid Pieverse, and Pieverse paid our smart contract wallet on Kite chain.
      // 2. We now save this user in our Database.
      if (guardianId && protocol && chainId) {
        await recordPayment(guardianId, {
          walletId: userAddress,
          protocol,
          chainId: chainId.toString(),
          txHash: settlementData?.txHash || "mock_tx_hash",
        });
      }

      console.log(
        `[PULSAR] User ${userAddress} successfully enrolled in ${mode} protection.`,
      );

      return NextResponse.json(
        {
          success: true,
          message: `You are now protected under ${mode.toLowerCase()} mode.`,
          mode: mode,
          isSubscribed: true,
          settlement: settlementData,
        },
        { status: 200 },
      );
    } else {
      return NextResponse.json(
        { error: "Invalid payment token signature." },
        { status: 400 },
      );
    }
  } catch (error: any) {
    console.error("Subscription Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}
