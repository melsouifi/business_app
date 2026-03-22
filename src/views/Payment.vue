<template>
    <div class="payment-wrapper">
        <div class="payment-card">
            <h1 class="title">🚀 Your Trial Has Ended</h1>
            <p class="subtitle">
                Unlock full access and enjoy unlimited usage forever.
            </p>

            <div class="price-box">
                <p class="price">$15 <span>one-time payment</span></p>
            </div>

            <div id="paypal-button-container" class="paypal-container"></div>

            <p class="note">Pay securely with PayPal or any major credit/debit card.</p>
        </div>
    </div>
</template>

<script setup>
import { onMounted } from "vue";
import { auth, db } from "../firebase";
import { doc, updateDoc } from "firebase/firestore";

onMounted(async () => {
    const user = auth.currentUser;
    if (!user) return;

    // ✅ Load PayPal script dynamically
    const paypalScript = document.createElement("script");
    paypalScript.src =
        "https://www.paypal.com/sdk/js?client-id=AWopQqC3c40qSsnTFgTuaUqG6ttREFP0pZGxkg79Qfdi0f0D5q0j6xNsAZTMKzlp4-uWZfCPsG6MhPes&currency=USD";
    paypalScript.onload = () => {
        window.paypal
            .Buttons({
                createOrder: (data, actions) => {
                    return actions.order.create({
                        purchase_units: [
                            {
                                description: "Business Finder App Full Access",
                                amount: { currency_code: "USD", value: "15.00" },
                            },
                        ],
                    });
                },
                onApprove: async (data, actions) => {
                    await actions.order.capture();

                    // ✅ Mark user as paid
                    const ref = doc(db, "users", user.uid);
                    await updateDoc(ref, { paid: true });

                    alert("✅ Payment successful! You now have full access.");
                    window.location.href = "#/home";
                },
                onError: () => alert("❌ Payment failed. Please try again."),
                style: {
                    layout: "vertical",
                    color: "gold",
                    shape: "rect",
                    label: "paypal",
                },
            })
            .render("#paypal-button-container");
    };
    document.body.appendChild(paypalScript);
});
</script>

<style scoped>
.payment-wrapper {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 100vh;
    background: linear-gradient(135deg, #005bea 0%, #00c6fb 100%);
    padding: 20px;
}

.payment-card {
    background: #fff;
    border-radius: 20px;
    max-width: 420px;
    width: 100%;
    text-align: center;
    padding: 40px 30px;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.15);
    animation: fadeIn 0.6s ease;
}

.title {
    font-size: 1.8rem;
    font-weight: 800;
    color: #222;
    margin-bottom: 10px;
}

.subtitle {
    font-size: 1.05rem;
    color: #555;
    margin-bottom: 30px;
}

.price-box {
    background: #f5f9ff;
    border: 2px solid #dbe8ff;
    border-radius: 12px;
    padding: 15px;
    margin-bottom: 25px;
}

.price {
    font-size: 2rem;
    font-weight: 900;
    color: #005bea;
}

.price span {
    display: block;
    font-size: 0.9rem;
    color: #666;
    margin-top: 5px;
}

.paypal-container {
    margin-top: 10px;
    margin-bottom: 20px;
    transition: all 0.3s ease;
}

.note {
    color: #777;
    font-size: 0.9rem;
    margin-top: 10px;
}

@keyframes fadeIn {
    from {
        opacity: 0;
        transform: translateY(15px);
    }

    to {
        opacity: 1;
        transform: translateY(0);
    }
}
</style>
