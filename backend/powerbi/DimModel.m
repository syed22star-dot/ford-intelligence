let Source=Table.Distinct(Table.SelectColumns(Listings,{"model"})), Sorted=Table.Sort(Source,{{"model",Order.Ascending}}) in Sorted
