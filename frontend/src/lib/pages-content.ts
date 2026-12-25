export const PAGES: Record<string, { title: string; intro: string; sections: [string, string][] }> = {
  about: { title: "About Veggora", intro: "Veggora is India’s marketplace for 100% vegan food, bakes and daily essentials.", sections: [
    ["Why we exist", "Finding genuinely vegan food should not need detective work. Every kitchen on Veggora declares that everything it lists is free from meat, fish, eggs, dairy, honey and any animal-derived ingredient."],
    ["How it works", "Enter your pincode, see the kitchens that deliver to you, and order from restaurants, cafés, bakeries, home chefs and cloud kitchens. Each kitchen is reviewed before it goes live, and food kitchens must have a verified FSSAI registration or licence."],
    ["For kitchens", "Open a free partner account, tell us where you deliver and start taking orders. We handle discovery, payments and payouts."]] },
  faq: { title: "Frequently asked questions", intro: "Quick answers to common questions.", sections: [
    ["Why do I need to enter a pincode?", "Each kitchen delivers to specific areas. Your pincode lets us show only the menus you can actually order from."],
    ["Is everything vegan?", "Yes. Kitchens declare 100% vegan menus and disclose any cross-contact. A “Vegan compliance reviewed” badge means our team has reviewed the declaration. It is not a third-party certification."],
    ["How do I sign in?", "Enter your email and we send you a one-time code. There is no password to remember."],
    ["Can I cancel an order?", "Yes, until the kitchen has finished preparing it. Online payments are refunded to the original payment method."]] },
  "shipping-policy": { title: "Shipping & delivery policy", intro: "How delivery works on Veggora.", sections: [
    ["Delivery areas", "Every kitchen sets the pincodes and distance it delivers to. If your pincode is not served you will see a message that the service is not available for your location."],
    ["Charges and minimum order", "Delivery fee and minimum order value are set by each kitchen and shown before you pay. If your order from one kitchen crosses the free-delivery amount, delivery is free."],
    ["Multiple kitchens", "Items from different kitchens are delivered separately, each with its own delivery fee."]] },
  "returns-refunds": { title: "Cancellations & refunds", intro: "When and how you are refunded.", sections: [
    ["Cancelling", "You can cancel an order, or individual items, before the kitchen marks it ready. After that, please contact the kitchen or our support."],
    ["Refunds", "Online payments are refunded to the original payment method, usually within 5-7 working days. Cash on delivery orders need no refund if cancelled before delivery."],
    ["Failed deliveries", "If a delivery cannot be completed and the order returns to the kitchen, you are refunded in full."]] },
  "privacy-policy": { title: "Privacy policy", intro: "How we handle your information.", sections: [
    ["What we collect", "Your email, name, delivery addresses, pincode and order history. We use your pincode only to show what is available near you."],
    ["How we use it", "To process orders, send order updates and one-time sign-in codes, and improve Veggora. We do not sell your personal data."],
    ["Your choices", "You can edit or delete saved addresses from your account, and contact us to delete your account."]] },
  terms: { title: "Terms of use", intro: "The rules for using Veggora.", sections: [
    ["Using Veggora", "You must provide accurate information and use Veggora lawfully. Kitchens are independent businesses responsible for the food they prepare and their licences."],
    ["Orders and payments", "Prices are set by kitchens and include applicable taxes. Payments are processed securely by our payment partner."],
    ["Vendors", "Vendors must keep valid licences, list only 100% vegan items and follow our vendor policies. We may suspend accounts that do not."]] },
};
