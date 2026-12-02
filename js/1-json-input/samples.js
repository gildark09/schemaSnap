/* =====================================================================
   MEMBER 1 — samples.js
   The 3 built-in demo diagrams. Each one has two JSON objects:
     gold     = the correct schema (SchemaSnap JSON v1). The sample picture is drawn from it.
     recorded = a pretend Claude reply (same JSON shape Claude returns), written by hand
                with typical reading mistakes: misspelled names, missing PK markers,
                unreadable cardinality and one connector that is not really in the picture.
   This lets the website work without Claude ("Scripted demo" engine).
   ===================================================================== */
const Samples = [
  {
    id: "store", title: "Online store", notation: "crows", note: "Crow's Foot · 5 entities", rotate: -1.2,
    gold: {
      format: "schemasnap/v1", name: "Online store", notation: "crows",
      entities: [
        { name: "Customer", x: 40, y: 40, attributes: [{ name: "customer_id", type: "INT", pk: true }, { name: "first_name", type: "VARCHAR(50)" }, { name: "last_name", type: "VARCHAR(50)" }, { name: "email", type: "VARCHAR(100)" }] },
        { name: "Order", x: 390, y: 40, attributes: [{ name: "order_id", type: "INT", pk: true }, { name: "order_date", type: "DATE" }, { name: "status", type: "VARCHAR(20)" }, { name: "customer_id", type: "INT", fk: "Customer.customer_id" }] },
        { name: "Category", x: 760, y: 40, attributes: [{ name: "category_id", type: "INT", pk: true }, { name: "name", type: "VARCHAR(50)" }] },
        { name: "Order Item", x: 390, y: 300, attributes: [{ name: "order_id", type: "INT", pk: true, fk: "Order.order_id" }, { name: "product_id", type: "INT", pk: true, fk: "Product.product_id" }, { name: "quantity", type: "INT" }, { name: "unit_price", type: "DECIMAL(10,2)" }] },
        { name: "Product", x: 760, y: 300, attributes: [{ name: "product_id", type: "INT", pk: true }, { name: "name", type: "VARCHAR(100)" }, { name: "price", type: "DECIMAL(10,2)" }, { name: "category_id", type: "INT", fk: "Category.category_id" }] },
      ],
      relationships: [
        { a: "Customer", b: "Order", endA: "1..1", endB: "0..N", label: "places" },
        { a: "Order", b: "Order Item", endA: "1..1", endB: "1..N", label: "contains" },
        { a: "Product", b: "Order Item", endA: "1..1", endB: "0..N", label: "appears in" },
        { a: "Category", b: "Product", endA: "1..1", endB: "0..N", label: "groups" },
      ],
    },
    recorded: {
      notation: "crows_foot",
      entities: [
        { label: "Customer", confidence: 0.97, attributes: [{ text: "customer_id", type_text: "INT", markers: ["PK"], confidence: 0.98 }, { text: "first_name", type_text: "VARCHAR(50)", markers: [], confidence: 0.95 }, { text: "last_name", type_text: "VARCHAR(50)", markers: [], confidence: 0.95 }, { text: "email", type_text: "VARCHAR(100)", markers: [], confidence: 0.93 }] },
        { label: "Order", confidence: 0.95, attributes: [{ text: "order_id", type_text: "INT", markers: ["PK"], confidence: 0.97 }, { text: "order_date", type_text: "DATE", markers: [], confidence: 0.94 }, { text: "status", type_text: "VARCHAR(20)", markers: [], confidence: 0.9 }, { text: "customer_id", type_text: "INT", markers: ["FK"], confidence: 0.92 }] },
        { label: "Category", confidence: 0.93, attributes: [{ text: "category_id", type_text: "INT", markers: [], confidence: 0.7 }, { text: "name", type_text: "VARCHAR(50)", markers: [], confidence: 0.94 }] },
        { label: "Order Item", confidence: 0.9, attributes: [{ text: "order_id", type_text: "INT", markers: ["PK", "FK"], confidence: 0.9 }, { text: "product_id", type_text: "INT", markers: ["PK"], confidence: 0.82 }, { text: "quantity", type_text: "INT", markers: [], confidence: 0.93 }, { text: "unit_price", type_text: "DECIMAL(10,2)", markers: [], confidence: 0.9 }] },
        { label: "Product", confidence: 0.96, attributes: [{ text: "product_id", type_text: "INT", markers: ["PK"], confidence: 0.96 }, { text: "name", type_text: "VARCHAR(100)", markers: [], confidence: 0.95 }, { text: "price", type_text: "DECIMAL(10.2)", markers: [], confidence: 0.7 }, { text: "category_id", type_text: "INT", markers: ["FK"], confidence: 0.9 }] },
      ],
      connectors: [
        { end1_entity: "Customer", end1_symbol: "||", end2_entity: "Order", end2_symbol: "|", label: "places", confidence: 0.58 },
        { end1_entity: "Order", end1_symbol: "||", end2_entity: "Order Item", end2_symbol: "|<", label: "contains", confidence: 0.9 },
        { end1_entity: "Product", end1_symbol: "||", end2_entity: "Order Item", end2_symbol: "o<", label: "appears in", confidence: 0.88 },
        { end1_entity: "Category", end1_symbol: "||", end2_entity: "Prodct", end2_symbol: "o<", label: "groups", confidence: 0.83 },
      ],
    },
  },
  {
    id: "uni", title: "University enrollment", notation: "chen", note: "Chen · 3 entities, M:N", rotate: 0.8,
    gold: {
      format: "schemasnap/v1", name: "University enrollment", notation: "chen",
      entities: [
        { name: "Student", x: 80, y: 190, attributes: [{ name: "student_id", type: "INT", pk: true }, { name: "name", type: "VARCHAR(100)" }, { name: "email", type: "VARCHAR(100)" }, { name: "year_level", type: "INT" }] },
        { name: "Course", x: 640, y: 190, attributes: [{ name: "course_code", type: "VARCHAR(10)", pk: true }, { name: "title", type: "VARCHAR(100)" }, { name: "units", type: "INT" }] },
        { name: "Instructor", x: 640, y: 560, attributes: [{ name: "instructor_id", type: "INT", pk: true }, { name: "name", type: "VARCHAR(100)" }, { name: "department", type: "VARCHAR(50)" }] },
      ],
      relationships: [
        { a: "Student", b: "Course", endA: "0..N", endB: "0..N", label: "enrolls" },
        { a: "Instructor", b: "Course", endA: "1..1", endB: "0..N", label: "teaches" },
      ],
    },
    recorded: {
      notation: "chen",
      entities: [
        { label: "Student", confidence: 0.96, attributes: [{ text: "student_id", type_text: "", markers: ["underline"], confidence: 0.9 }, { text: "name", type_text: "", markers: [], confidence: 0.95 }, { text: "email", type_text: "", markers: [], confidence: 0.9 }, { text: "year_level", type_text: "", markers: [], confidence: 0.85 }] },
        { label: "Course", confidence: 0.95, attributes: [{ text: "course_code", type_text: "", markers: ["underline"], confidence: 0.88 }, { text: "title", type_text: "", markers: [], confidence: 0.93 }, { text: "unit5", type_text: "", markers: [], confidence: 0.6 }] },
        { label: "Instructor", confidence: 0.94, attributes: [{ text: "instructor_id", type_text: "", markers: [], confidence: 0.72 }, { text: "name", type_text: "", markers: [], confidence: 0.93 }, { text: "department", type_text: "", markers: [], confidence: 0.9 }] },
      ],
      connectors: [
        { end1_entity: "Student", end1_symbol: "M", end2_entity: "Course", end2_symbol: "N", label: "enrolls", confidence: 0.9 },
        { end1_entity: "Instructor", end1_symbol: "1", end2_entity: "Course", end2_symbol: "", label: "teaches", confidence: 0.8 },
        { end1_entity: "Student", end1_symbol: "1", end2_entity: "Instructor", end2_symbol: "N", label: "advises", confidence: 0.41 },
      ],
    },
  },
  {
    id: "lib", title: "Library loans", notation: "uml", note: "UML-style · 4 entities", rotate: 1.6,
    gold: {
      format: "schemasnap/v1", name: "Library loans", notation: "uml",
      entities: [
        { name: "Member", x: 40, y: 50, attributes: [{ name: "member_id", type: "INT", pk: true }, { name: "full_name", type: "VARCHAR(100)" }, { name: "joined_on", type: "DATE" }] },
        { name: "Loan", x: 400, y: 50, attributes: [{ name: "loan_id", type: "INT", pk: true }, { name: "loan_date", type: "DATE" }, { name: "due_date", type: "DATE" }, { name: "return_date", type: "DATE" }, { name: "member_id", type: "INT", fk: "Member.member_id" }, { name: "isbn", type: "VARCHAR(13)", fk: "Book.isbn" }] },
        { name: "Book", x: 400, y: 330, attributes: [{ name: "isbn", type: "VARCHAR(13)", pk: true }, { name: "title", type: "VARCHAR(200)" }, { name: "published_year", type: "INT" }] },
        { name: "Author", x: 760, y: 330, attributes: [{ name: "author_id", type: "INT", pk: true }, { name: "name", type: "VARCHAR(100)" }] },
      ],
      relationships: [
        { a: "Member", b: "Loan", endA: "1..1", endB: "0..N", label: "borrows" },
        { a: "Book", b: "Loan", endA: "1..1", endB: "0..N", label: "is loaned in" },
        { a: "Book", b: "Author", endA: "1..N", endB: "1..N", label: "written by" },
      ],
    },
    recorded: {
      notation: "uml",
      entities: [
        { label: "Member", confidence: 0.95, attributes: [{ text: "member_id", type_text: "int", markers: ["PK"], confidence: 0.95 }, { text: "full_name", type_text: "String", markers: [], confidence: 0.93 }, { text: "joined_on", type_text: "Date", markers: [], confidence: 0.92 }] },
        { label: "Loan", confidence: 0.93, attributes: [{ text: "loan_id", type_text: "int", markers: ["PK"], confidence: 0.95 }, { text: "loan_date", type_text: "Date", markers: [], confidence: 0.94 }, { text: "due_date", type_text: "Date", markers: [], confidence: 0.93 }, { text: "retum_date", type_text: "Date", markers: [], confidence: 0.62 }, { text: "member_id", type_text: "int", markers: ["FK"], confidence: 0.9 }, { text: "isbn", type_text: "String", markers: ["FK"], confidence: 0.88 }] },
        { label: "Book", confidence: 0.96, attributes: [{ text: "isbn", type_text: "String", markers: ["PK"], confidence: 0.93 }, { text: "title", type_text: "String", markers: [], confidence: 0.95 }, { text: "published_year", type_text: "int", markers: [], confidence: 0.92 }] },
        { label: "Autor", confidence: 0.64, attributes: [{ text: "author_id", type_text: "int", markers: ["PK"], confidence: 0.9 }, { text: "name", type_text: "String", markers: [], confidence: 0.93 }] },
      ],
      connectors: [
        { end1_entity: "Member", end1_symbol: "1", end2_entity: "Loan", end2_symbol: "0..1", label: "borrows", confidence: 0.6 },
        { end1_entity: "Book", end1_symbol: "1", end2_entity: "Loan", end2_symbol: "*", label: "is loaned in", confidence: 0.9 },
        { end1_entity: "Book", end1_symbol: "1..*", end2_entity: "Autor", end2_symbol: "1..*", label: "written by", confidence: 0.87 },
      ],
    },
  },
];
